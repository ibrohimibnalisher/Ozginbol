import type { Macros } from "./types";

/**
 * Reads the nutrition table of a package label from OCR text.
 *
 * Labels in Uzbekistan are printed in Uzbek (Latin or Cyrillic), Russian
 * or English, usually as "Пищевая ценность в 100 г: белки 3,0 г, жиры 3,2 г,
 * углеводы 4,7 г. Энергетическая ценность 60 ккал / 251 кДж".
 * On-device OCR often reads Cyrillic letters as Latin look-alikes
 * ("белки" -> "6eлки", "жиры" -> "xиpы"), so keywords are matched after
 * folding both scripts to one skeleton.
 */
export interface LabelReading {
  protein?: number;
  fat?: number;
  carbs?: number;
  /** Calories printed on the label. */
  kcal?: number;
  /** 4 × protein + 9 × fat + 4 × carbs, when all three are known. */
  kcalFromMacros?: number;
  /** Whether the numbers are for 100 g/ml or for one portion. */
  per: "100" | "portion";
  /** Portion weight in grams, when the label states it. */
  portionGrams?: number;
  /** Which values were found by keyword and which were guessed from the order Б/Ж/У. */
  guessed: boolean;
}

// Fold Cyrillic and Latin look-alikes to one lowercase skeleton.
const FOLD: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "i", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p",
  р: "r", с: "s", т: "t", у: "u", ф: "f", х: "x", ц: "s", ч: "ch", ш: "sh", щ: "sh", ъ: "", ы: "i", ь: "", э: "e", ю: "yu", я: "ya",
  ў: "o", қ: "q", ғ: "g", ҳ: "h", "6": "6",
};

function fold(s: string): string {
  let out = "";
  for (const ch of s.toLowerCase()) out += FOLD[ch] ?? ch;
  return out.replace(/[ʻʼ’`']/g, "");
}

// Keyword skeletons after fold(). OCR'd Cyrillic is covered by the
// look-alike spellings (6 for б, n/u for и/л, x/k for ж, y/r for у/г).
const KEYS: { key: "protein" | "fat" | "carbs"; re: RegExp }[] = [
  { key: "protein", re: /(belk|belok|6elk|6enk|6elok|benk|oqsil|oksil|protein|prote|eiwei)/ },
  { key: "fat", re: /(jir|xir|xip|jip|yog(?!ur)|fat\b|fats|lipid|fett)/ },
  { key: "carbs", re: /(uglev|yglev|ugnev|ygnev|uglevod|carb|kohlenh)/ },
];
const KCAL = /(\d+[.,]?\d*)\s*(kkal|kcal|kkai|kka1|kkaл|kal\b|ккал)/;
const KCAL_AFTER = /(energ|kaloriya|kalori|calori|energy)[^\d]{0,40}(\d+[.,]?\d*)\s*(kkal|kcal|kal)?/;
const NUM = /(\d+[.,]?\d*)/;

const num = (s: string) => parseFloat(s.replace(",", "."));
const ok = (n: number, max: number) => Number.isFinite(n) && n >= 0 && n <= max;

export function parseNutritionLabel(raw: string): LabelReading | null {
  const text = fold(raw.replace(/\r/g, "\n"));
  const out: LabelReading = { per: "100", guessed: false };

  // A label may say "на 100 г" or "в 1 порции (30 г)".
  const portion = /(porsi|portsi|serving|porci)[^\d]{0,20}(\d+[.,]?\d*)\s*(g|gr|ml)\b/.exec(text);
  if (portion && !/100\s*(g|gr|ml)/.test(text.slice(Math.max(0, portion.index - 60), portion.index + 60))) {
    out.per = "portion";
    out.portionGrams = num(portion[2]!);
  }

  // Keyword followed by its number ("белки 3,0 г", "Oqsillar: 3 g", "Protein 3.0g").
  for (const { key, re } of KEYS) {
    const m = new RegExp(re.source + "[^\\d\\n]{0,25}" + NUM.source).exec(text);
    if (m) {
      const v = num(m[m.length - 1]!);
      if (ok(v, 100)) out[key] = v;
    }
  }

  // Calories: "60 ккал" or "Энергетическая ценность 60".
  const kcalTxt = text.replace(/(\d+[.,]?\d*)\s*(kdj|kdzh|kj)\b/g, " ");
  const k1 = KCAL.exec(kcalTxt);
  const k2 = KCAL_AFTER.exec(kcalTxt);
  const kcal = k1 ? num(k1[1]!) : k2 ? num(k2[2]!) : NaN;
  if (ok(kcal, 900)) out.kcal = Math.round(kcal);
  else {
    const kj = /(\d+[.,]?\d*)\s*(kdj|kdzh|kj)\b/.exec(text);
    if (kj && ok(num(kj[1]!) / 4.184, 900)) out.kcal = Math.round(num(kj[1]!) / 4.184);
  }

  // Short form "Б 3,0 Ж 3,2 У 4,7" / "B/J/U: 3/3.2/4.7", or keywords lost by OCR:
  // Russian labels always list protein, fat, carbs in this order.
  const found = (["protein", "fat", "carbs"] as const).filter((k) => out[k] !== undefined).length;
  if (found < 3) {
    const short = /\bb\s*[:.]?\s*(\d+[.,]?\d*)[^\d]{1,8}j\s*[:.]?\s*(\d+[.,]?\d*)[^\d]{1,8}u\s*[:.]?\s*(\d+[.,]?\d*)/.exec(text);
    const grams = [...text.matchAll(/(\d+[.,]?\d*)\s*(g|gr)\b/g)].map((m) => num(m[1]!)).filter((v) => ok(v, 100) && v !== 100);
    // Table layout: the three keywords on separate lines, numbers below them.
    const firstKey = Math.min(...KEYS.map(({ re }) => re.exec(text)?.index ?? Infinity));
    const tableNums = Number.isFinite(firstKey)
      ? [...text.slice(firstKey).matchAll(/(\d+[.,]?\d*)(?!\s*(kkal|kcal|kdj|kj|%))/g)].map((m) => num(m[1]!)).filter((v) => ok(v, 100) && v !== 100)
      : [];
    const seq = short
      ? [num(short[1]!), num(short[2]!), num(short[3]!)]
      : found === 0 && tableNums.length >= 3
        ? tableNums.slice(0, 3)
        : found === 0 && grams.length >= 3 && grams.length <= 6
          ? grams.slice(0, 3)
          : null;
    if (seq) {
      out.protein ??= seq[0];
      out.fat ??= seq[1];
      out.carbs ??= seq[2];
      out.guessed = !short && !(found === 0 && tableNums.length >= 3 && Number.isFinite(firstKey));
    }
  }

  if (out.protein !== undefined && out.fat !== undefined && out.carbs !== undefined) {
    out.kcalFromMacros = Math.round(4 * out.protein + 9 * out.fat + 4 * out.carbs);
  }
  if (out.protein === undefined && out.fat === undefined && out.carbs === undefined && out.kcal === undefined) return null;
  return out;
}

/** Macros for saving: label calories when printed, otherwise computed from macros. */
export function labelMacros(r: LabelReading): Macros | null {
  const kcal = r.kcal ?? r.kcalFromMacros;
  if (kcal === undefined) return null;
  return { kcal, protein: r.protein ?? 0, fat: r.fat ?? 0, carbs: r.carbs ?? 0 };
}
