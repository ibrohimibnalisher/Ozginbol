import { describe, expect, it } from "vitest";
import { labelMacros, parseNutritionLabel } from "../src";

describe("parseNutritionLabel", () => {
  it("reads a Russian label", () => {
    const r = parseNutritionLabel("Пищевая ценность в 100 г: белки 3,0 г, жиры 3,2 г, углеводы 4,7 г. Энергетическая ценность 251 кДж / 60 ккал")!;
    expect(r).toMatchObject({ protein: 3, fat: 3.2, carbs: 4.7, kcal: 60, per: "100", guessed: false });
    expect(r.kcalFromMacros).toBe(60);
  });

  it("reads Uzbek Latin and Cyrillic labels", () => {
    expect(parseNutritionLabel("100 g mahsulotda: Oqsillar - 18 g, Yog'lar - 9 g, Uglevodlar - 3 g. Energiya qiymati 165 kkal")).toMatchObject({ protein: 18, fat: 9, carbs: 3, kcal: 165 });
    expect(parseNutritionLabel("Оқсиллар 7,5 г; Ёғлар 1,2 г; Углеводлар 50 г; 240 ккал")).toMatchObject({ protein: 7.5, fat: 1.2, carbs: 50, kcal: 240 });
  });

  it("reads an English label and skips kJ", () => {
    expect(parseNutritionLabel("Nutrition per 100g\nEnergy 1046kJ / 250kcal\nFat 10g\nof which saturates 4g\nCarbohydrate 30g\nProtein 8g")).toMatchObject({ protein: 8, fat: 10, carbs: 30, kcal: 250 });
  });

  it("copes with Cyrillic read as Latin look-alikes", () => {
    expect(parseNutritionLabel("6eлки 3,0 r, xиpы 3,2 r, yглeвoды 4,7 r. 60 kkaл")).toMatchObject({ protein: 3, fat: 3.2, carbs: 4.7, kcal: 60 });
  });

  it("reads a table where numbers are on separate lines", () => {
    const r = parseNutritionLabel("Белки\nЖиры\nУглеводы\n3,0\n3,2\n4,7\n60 ккал")!;
    expect(r).toMatchObject({ protein: 3, fat: 3.2, carbs: 4.7, kcal: 60 });
  });

  it("reads the short Б/Ж/У form", () => {
    expect(parseNutritionLabel("Б/Ж/У на 100 г: Б 12 Ж 5 У 60, 330 ккал")).toMatchObject({ protein: 12, fat: 5, carbs: 60, kcal: 330 });
  });

  it("computes calories when the label omits them", () => {
    const r = parseNutritionLabel("Protein 10g, Fat 5g, Carbohydrate 20g")!;
    expect(r.kcal).toBeUndefined();
    expect(labelMacros(r)).toEqual({ kcal: 165, protein: 10, fat: 5, carbs: 20 });
  });

  it("does not take yogurt for fat and returns null for unrelated text", () => {
    expect(parseNutritionLabel("Yogurt natural, protein 4g")?.fat).toBeUndefined();
    expect(parseNutritionLabel("Срок годности до 12.03")).toBeNull();
  });
});
