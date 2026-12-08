export type Lang = "uz" | "ru" | "en";

/** Portion units people actually use when they talk about food. */
export type UnitKey =
  | "g"
  | "ml"
  | "dona" // one piece: 1 ta somsa, 1 dona olma
  | "porsiya" // a normal restaurant / home serving (tarelka)
  | "lagan" // a big shared plate (mainly for osh)
  | "kosa" // soup bowl
  | "piyola" // tea bowl, ~150 ml
  | "stakan" // glass, ~250 ml
  | "bolak" // slice / piece cut from something bigger
  | "osh_qoshiq" // tablespoon
  | "choy_qoshiq" // teaspoon
  | "six" // skewer (shashlik)
  | "banka" // can, 330 ml
  | "shisha" // bottle, 500 ml
  | "hovuch"; // handful

export interface Macros {
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  fiber?: number;
}

/** Vitamins and minerals. Units: sugar g; vitA, vitD, vitB12, folate µg; the rest mg. */
export interface Micros {
  sugar: number;
  sodium: number;
  potassium: number;
  calcium: number;
  iron: number;
  magnesium: number;
  zinc: number;
  vitA: number;
  vitC: number;
  vitD: number;
  vitB12: number;
  folate: number;
}

export type SizeKey = "kichik" | "orta" | "katta";

export interface RecipeItem {
  id: string;
  grams: number;
}

export interface Recipe {
  items: RecipeItem[];
  yieldG: number;
  note: string;
}

export type FoodCategory =
  | "milliy" // Uzbek / Central Asian dishes
  | "non" // bread & bakery
  | "gosht" // meat, fish, eggs
  | "sut" // dairy
  | "don" // grains, pasta, potatoes
  | "sabzavot"
  | "meva"
  | "yongoq"
  | "ichimlik"
  | "shirinlik"
  | "fastfud"
  | "yog"
  | "xomashyo" // raw ingredients for recipes
  | "boshqa";

export interface Food {
  id: string;
  name: Record<Lang, string>;
  /** Extra spellings people type, in any language/script. Lowercase. */
  aliases: string[];
  category: FoodCategory;
  /** Nutrition per 100 g (or 100 ml for drinks). */
  per100: Macros;
  /** Grams (or ml) in one of each unit. */
  portions: Partial<Record<UnitKey, number>>;
  /** Unit used when the user gives only a number ("2 somsa") or nothing ("osh"). */
  defaultUnit: UnitKey;
  liquid?: boolean;
  /**
   * Where the numbers come from. "usda": USDA FoodData Central;
   * "ru-table": Russian standard composition tables (Skurikhin);
   * "recipe": computed from a typical Uzbek home/restaurant recipe.
   */
  source: "usda" | "ru-table" | "recipe" | "label" | "user";
  /** Exact citation (dataset + item), when known. */
  ref?: string;
  /** For recipe dishes: the ingredients the numbers are computed from. */
  recipe?: Recipe;
  /** Vitamins and minerals per 100 g, when known. */
  micros?: Micros;
  /** EAN/UPC barcode of a packaged product, so the next scan finds it. */
  barcode?: string;
  /** Maker of a packaged product, for grouping search results. */
  brand?: string;
  /** Grams of one default unit for small / medium / large pieces. */
  sizes?: Partial<Record<SizeKey, number>>;
}

export interface ParsedItem {
  /** Text fragment this item came from. */
  input: string;
  food: Food;
  quantity: number;
  unit: UnitKey;
  grams: number;
  nutrition: Macros;
  /** 0..1, how sure the matcher is about the food. */
  confidence: number;
  size?: SizeKey;
}

export interface ParseResult {
  items: ParsedItem[];
  /** Fragments we could not match to any food. */
  unknown: string[];
  total: Macros;
}
