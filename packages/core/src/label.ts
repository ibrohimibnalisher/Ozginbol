import type { Macros } from "./types";

/**
 * Reads the nutrition table of a package label from OCR text.
 *
 * Labels in Uzbekistan are printed in Uzbek (Latin or Cyrillic), Russian
 * or English, in many layouts:
 *  - inline: "белки 3,0 г, жиры 3,2 г, углеводы 4,7 г";
 *  - a table with the value on the same row: "Yog'lar ........ 3,2 g";
 *  - the value under its name: "Yog'" on one line, "3,2" on the next;
 *  - a column of names and a separate column of values.
 * On-device OCR often reads Cyrillic letters as Latin look-alikes
 * ("белки" -> "6eлки", "жиры" -> "xиpы"), so keywords are matched after
 * folding both scripts to one skeleton, with the common misreadings listed.
 *
 * The rule that covers every layout: a name with a number after it on the
 * same row takes that number; a name with no number on its row waits, and
 * the rows of bare numbers that follow are handed out to waiting names in
 * order. A name whose number OCR lost is left empty, never filled with the
 * next one's value.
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
  /** True when the values were assigned by position only (no names were read next to them). */
  guessed: boolean;
}

/** One line of recognised text and its box on the photo, in pixels. */
export interface OcrLine {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

// Fold Cyrillic and Latin look-alikes to one lowercase skeleton.
const FOLD: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "i", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p",
  р: "r", с: "s", т: "t", у: "u", ф: "f", х: "x", ц: "s", ч: "ch", ш: "sh", щ: "sh", ъ: "", ы: "i", ь: "", э: "e", ю: "yu", я: "ya",
  ў: "o", қ: "q", ғ: "g", ҳ: "h", ë: "yo", "ı": "i",
};

function fold(s: string): string {
  let out = "";
  for (const ch of s.toLowerCase()) out += FOLD[ch] ?? ch;
  return (
    out
      .replace(/[ʻʼ’‘`'´]/g, "")
      // OCR reads 0 as o inside numbers ("3,O g", "O,5 g").
      .replace(/(\d)[.,]o\b/g, "$1.0")
      .replace(/\bo[.,](\d)/g, "0.$1")
  );
}

type Kind = "protein" | "fat" | "carbs" | "energy" | "skip";

// Keyword skeletons after fold(). The odd spellings are what ML Kit's Latin
// model makes of Cyrillic print: б -> 6, л -> n, и -> u, у -> y, г -> r,
// ж -> x/k, ы -> bl.
const WORDS: { kind: Kind; re: RegExp }[] = [
  // Parts of a value that are not one of ours ("of which saturates 4 g", "в т.ч. сахара 3 г", "соль 0,5 г").
  {
    kind: "skip",
    re: /(saturat|nasish|nasysh|toyingan|trans\b|transjir|sugar|sahar|saxar|shakar|fibre|fiber|kletch|shundan|of which|v t\.? ?ch|shu jumladan|jumladan|polyol|starch|krahmal|kraxmal|natri|sodium|salt\b|tuz\b|\bsol\b|zola|\bwater\b|\bsuv\b|vlaga|namlik)/g,
  },
  { kind: "protein", re: /([b6][eo][lnu]k|belok|bilk|oqsil|oksil|ogsil|0qsil|protein|prote[il]n|eiwei|prot\b)/g },
  { kind: "fat", re: /(jir|xir|xip|jip|\b[xk]up[bi]|xmp|kmp|mupb|yog(?!ur|a)|y0g|\bfat\b|fats|\blipid|\bfett)/g },
  { kind: "carbs", re: /([uy][gr][ln]e[vb]|uglev|carbo|\bcarb|kohlenh|\bugl\b)/g },
  { kind: "energy", re: /(energ|kaloriya|kalori|calori|enerji)/g },
];

// A number and the unit right after it.
const NUM = /(\d+(?:[.,]\d+)?)\s*(%|kkal|kcal|kkai|kka1|kal\b|kdj|kdzh|kdj|kj|mg|mkg|g\b|gr\b|r\b|ml\b)?/g;

type Unit = "pct" | "kcal" | "kj" | "mg" | "g" | "";
type Num = { v: number; unit: Unit; at: number };
type Word = { kind: Kind; at: number; end: number };

const unitOf = (u: string | undefined): Unit =>
  !u ? "" : u === "%" ? "pct" : /^k(kal|cal|kai|ka1)|^kal/.test(u) ? "kcal" : /^k(dj|dzh|j)/.test(u) ? "kj" : /^m(g|kg)/.test(u) ? "mg" : "g";
const toNum = (s: string) => parseFloat(s.replace(",", "."));

function wordsIn(line: string): Word[] {
  const found: Word[] = [];
  for (const { kind, re } of WORDS) {
    re.lastIndex = 0;
    for (let m = re.exec(line); m; m = re.exec(line)) found.push({ kind, at: m.index, end: m.index + m[0].length });
  }
  found.sort((a, b) => a.at - b.at);
  // Drop matches inside a longer one, and merge a qualifier with the name it
  // qualifies ("saturated fat", "насыщенные жиры", "of which sugars").
  const out: Word[] = [];
  for (const w of found) {
    const prev = out[out.length - 1];
    if (prev && w.at < prev.end) continue;
    if (prev && prev.kind === "skip" && w.at - prev.end <= 14 && !/\d/.test(line.slice(prev.end, w.at))) {
      prev.end = w.end;
      continue;
    }
    out.push({ ...w });
  }
  return out;
}

function numbersIn(line: string, from: number, to: number): Num[] {
  const out: Num[] = [];
  const part = line.slice(from, to);
  NUM.lastIndex = 0;
  for (let m = NUM.exec(part); m; m = NUM.exec(part)) {
    // Skip digits glued to letters (codes such as "E330", "B12").
    const before = part[m.index - 1];
    if (before && /[a-z]/.test(before)) continue;
    out.push({ v: toNum(m[1]!), unit: unitOf(m[2]), at: from + m.index });
  }
  return out;
}

const macroOk = (n: Num) => (n.unit === "" || n.unit === "g") && n.v >= 0 && n.v < 100;

/** Picks the value of a name from the numbers that follow it. */
function valueFor(kind: Kind, nums: Num[]): Num | undefined {
  if (kind === "energy") return nums.find((n) => n.unit === "kcal") ?? nums.find((n) => n.unit === "" && n.v > 0 && n.v <= 900) ?? nums.find((n) => n.unit === "kj");
  if (kind === "skip") return nums.find((n) => n.unit !== "pct");
  // "Жирность 3,2 %" / "Yog'liligi 2,5 %": fat per 100 g, printed as a percentage.
  if (kind === "fat") return nums.find(macroOk) ?? nums.find((n) => n.unit === "pct" && n.v < 100);
  return nums.find(macroOk);
}

type Acc = { protein?: number; fat?: number; carbs?: number; energy?: Num; kcalUnit?: number; byOrder: boolean };

function assign(acc: Acc, kind: Kind, n: Num, byOrder: boolean) {
  if (kind === "skip") return;
  if (kind === "energy") {
    acc.energy ??= n;
    return;
  }
  if (acc[kind] === undefined) {
    acc[kind] = n.v;
    if (byOrder) acc.byOrder = true;
  }
}

function readRows(rows: string[]): Acc {
  const acc: Acc = { byOrder: false };
  const waiting: Kind[] = [];
  let idle = 0;
  for (const raw of rows) {
    // Dates, times and long codes are never values.
    const row = raw.replace(/\d+[./-]\d+[./-]\d+/g, " ").replace(/\d+:\d+/g, " ").replace(/\d{5,}/g, " ");
    // The ingredients list mentions fat and sugar ("o'simlik yog'i, shakar, tuz") without values.
    if (/(tarkib|sostav|ingredi|zutaten)/.test(row) || ((row.match(/,/g) ?? []).length >= 4 && !/\d/.test(row))) continue;
    const words = wordsIn(row);
    for (const n of numbersIn(row, 0, row.length)) if (n.unit === "kcal" && n.v > 0 && n.v <= 900) acc.kcalUnit ??= n.v;
    if (words.length === 0) {
      // Names wait a few rows for their values, then give up.
      if (waiting.length && ++idle > 8) waiting.length = 0;
      // A row of bare numbers: hand them to the names waiting above. A row of
      // other words ("Saqlash muddati 6 oy") is not a row of values.
      const letters = row.replace(/(\d+(?:[.,]\d+)?)\s*(%|kkal|kcal|kdj|kj|mg|g\b|gr\b|r\b|ml\b)?/g, " ").replace(/[^a-z]/g, "");
      if (letters.length > 6) continue;
      for (const n of numbersIn(row, 0, row.length)) {
        const head = waiting[0];
        if (!head) break;
        if (n.unit === "pct" || n.unit === "mg") continue;
        if (head === "energy") {
          if (n.unit === "kcal" || n.unit === "kj" || (n.unit === "" && n.v > 0 && n.v <= 900)) {
            assign(acc, "energy", n, true);
            waiting.shift();
          }
          continue;
        }
        if (n.unit === "kcal" || n.unit === "kj") {
          // Energy printed among the values while energy's name was not read.
          if (waiting.includes("energy")) waiting.splice(waiting.indexOf("energy"), 1);
          continue;
        }
        if (head === "skip" ? n.v >= 0 : macroOk(n)) {
          assign(acc, head, n, true);
          waiting.shift();
        }
      }
      continue;
    }
    // A row with names. Each name takes the first fitting number before the next name.
    const lone: Kind[] = [];
    words.forEach((w, i) => {
      const end = words[i + 1]?.at ?? row.length;
      const v = valueFor(w.kind, numbersIn(row, w.end, end));
      if (v) assign(acc, w.kind, v, false);
      else lone.push(w.kind);
    });
    // Names that got numbers on this row cancel older waiting names only when
    // every name on the row was paired: then this is an inline table, and the
    // older waiting names lost their numbers to OCR.
    if (lone.length === 0) waiting.length = 0;
    else waiting.push(...lone);
    idle = 0;
  }
  return acc;
}

/** Lines of OCR text in reading order: rows top to bottom, left to right inside a row. */
export function rowsFromLines(lines: OcrLine[]): string[] {
  const ls = lines.filter((l) => l.text.trim() !== "" && l.h > 0).sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  const rows: OcrLine[][] = [];
  for (const l of ls) {
    const cy = l.y + l.h / 2;
    const row = rows.find((r) => {
      const ref = r[0]!;
      return Math.abs(ref.y + ref.h / 2 - cy) < Math.min(ref.h, l.h) * 0.55;
    });
    if (row) row.push(l);
    else rows.push([l]);
  }
  return rows.map((r) => r.sort((a, b) => a.x - b.x).map((l) => l.text).join("   "));
}

function finish(acc: Acc, text: string): LabelReading | null {
  const out: LabelReading = { per: "100", guessed: false };

  // Short form "Б 3,0 Ж 3,2 У 4,7" / "B/J/U: 3/3.2/4.7".
  if (acc.protein === undefined || acc.fat === undefined || acc.carbs === undefined) {
    const short = /\bb\s*[:.]?\s*(\d+(?:[.,]\d+)?)[^\d]{1,8}j\s*[:.]?\s*(\d+(?:[.,]\d+)?)[^\d]{1,8}u\s*[:.]?\s*(\d+(?:[.,]\d+)?)/.exec(text);
    const bju = /\bb\s*\/\s*j\s*\/\s*u\b[^\d]{0,30}(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)/.exec(text);
    const m = short ?? bju;
    if (m) {
      acc.protein ??= toNum(m[1]!);
      acc.fat ??= toNum(m[2]!);
      acc.carbs ??= toNum(m[3]!);
    }
  }
  for (const k of ["protein", "fat", "carbs"] as const) if (acc[k] !== undefined && acc[k]! < 100) out[k] = acc[k];
  out.guessed = acc.byOrder;

  const e = acc.energy;
  const kcal = acc.kcalUnit ?? (e ? (e.unit === "kj" ? e.v / 4.184 : e.v) : undefined);
  if (kcal !== undefined && kcal > 0 && kcal <= 900) out.kcal = Math.round(kcal);
  else {
    const kj = /(\d+(?:[.,]\d+)?)\s*(kdj|kdzh|kj)\b/.exec(text);
    if (kj && toNum(kj[1]!) / 4.184 <= 900) out.kcal = Math.round(toNum(kj[1]!) / 4.184);
  }

  // A label may say "на 100 г" or "в 1 порции (30 г)".
  const portion = /(porsi|portsi|serving|porci|porsiya)[^\d]{0,20}(\d+(?:[.,]\d+)?)\s*(g|gr|ml)\b/.exec(text);
  if (portion && !/100\s*(g|gr|ml)/.test(text.slice(Math.max(0, portion.index - 60), portion.index + 60))) {
    out.per = "portion";
    out.portionGrams = toNum(portion[2]!);
  }

  if (out.protein !== undefined && out.fat !== undefined && out.carbs !== undefined) {
    out.kcalFromMacros = Math.round(4 * out.protein + 9 * out.fat + 4 * out.carbs);
  }
  if (out.protein === undefined && out.fat === undefined && out.carbs === undefined && out.kcal === undefined) return null;
  return out;
}

/** Reads a label from plain OCR text (lines separated by newlines). */
export function parseNutritionLabel(raw: string): LabelReading | null {
  const text = fold(raw.replace(/\r/g, "\n"));
  const rows = text.split("\n").filter((r) => r.trim() !== "");
  return finish(readRows(rows), text.replace(/\n/g, " "));
}

/**
 * Reads a label from OCR lines with their positions. Lines on the same row
 * of the photo are joined first, so a name and its value printed far apart
 * on one row still meet.
 */
export function parseNutritionLines(lines: OcrLine[]): LabelReading | null {
  const rows = rowsFromLines(lines.map((l) => ({ ...l, text: fold(l.text) })));
  const byRows = finish(readRows(rows), rows.join(" "));
  // OCR's own line order, as a second opinion for tilted photos where rows don't line up.
  const byText = parseNutritionLabel(lines.map((l) => l.text).join("\n"));
  if (!byRows) return byText;
  if (!byText) return byRows;
  const merged: LabelReading = { ...byRows };
  for (const k of ["protein", "fat", "carbs", "kcal"] as const) merged[k] ??= byText[k];
  if (merged.protein !== undefined && merged.fat !== undefined && merged.carbs !== undefined) {
    merged.kcalFromMacros = Math.round(4 * merged.protein + 9 * merged.fat + 4 * merged.carbs);
  }
  return merged;
}

/**
 * Combines readings of several camera frames: a value counts once two frames
 * agree on it (or one frame, when only one frame has read that value so far
 * and `final` is set).
 */
export function combineReadings(readings: LabelReading[], final = false): LabelReading | null {
  if (readings.length === 0) return null;
  const pick = (k: "protein" | "fat" | "carbs" | "kcal"): number | undefined => {
    const counts = new Map<number, number>();
    for (const r of readings) if (r[k] !== undefined) counts.set(r[k]!, (counts.get(r[k]!) ?? 0) + 1);
    let best: number | undefined;
    let n = 0;
    for (const [v, c] of counts) if (c > n) [best, n] = [v, c];
    return n >= 2 || (final && n >= 1) ? best : undefined;
  };
  const out: LabelReading = { per: readings[readings.length - 1]!.per, guessed: readings.every((r) => r.guessed) };
  const portion = readings.find((r) => r.portionGrams)?.portionGrams;
  if (portion) out.portionGrams = portion;
  for (const k of ["protein", "fat", "carbs", "kcal"] as const) {
    const v = pick(k);
    if (v !== undefined) out[k] = v;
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
