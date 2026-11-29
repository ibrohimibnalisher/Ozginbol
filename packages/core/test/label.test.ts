import { describe, expect, it } from "vitest";
import { combineReadings, labelMacros, parseNutritionLabel, parseNutritionLines, type OcrLine } from "../src";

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

describe("label layouts", () => {
  it("reads a value printed under its name, after unreadable text", () => {
    const r = parseNutritionLabel("Shsjdjdjdhdhfjfj\nOqsil 5,1 g\nYog'\n3,2 g\nUglevod 12 g")!;
    expect(r).toMatchObject({ protein: 5.1, fat: 3.2, carbs: 12 });
    expect(r.kcalFromMacros).toBe(97);
  });

  it("reads a column of names and a separate column of values", () => {
    expect(parseNutritionLabel("Пищевая ценность на 100 г\nБелки, г\nЖиры, г\nв т.ч. насыщенные\nУглеводы, г\nЭнергетическая ценность\n6,2\n8,5\n5,1\n20,4\n172 ккал")).toMatchObject({
      protein: 6.2,
      fat: 8.5,
      carbs: 20.4,
      kcal: 172,
    });
  });

  it("reads names in one row and values in the next", () => {
    expect(parseNutritionLabel("Oqsillar   Yog'lar   Uglevodlar\n100 g da\n2,8 g   3,2 g   4,7 g")).toMatchObject({ protein: 2.8, fat: 3.2, carbs: 4.7 });
  });

  it("leaves a value empty when OCR lost it, instead of shifting the next one", () => {
    const r = parseNutritionLabel("Белки 3,0 г\nЖиры\nУглеводы 4,7 г\nЭнергетическая ценность 60 ккал")!;
    expect(r).toMatchObject({ protein: 3, carbs: 4.7, kcal: 60 });
    expect(r.fat).toBeUndefined();
  });

  it("does not take saturates, sugars or salt for the main values", () => {
    expect(parseNutritionLabel("Fat 10 g\nSaturated fat 4 g\nCarbohydrate 30 g\nof which sugars 12 g\nProtein 8 g\nSalt 0.5 g")).toMatchObject({ protein: 8, fat: 10, carbs: 30 });
  });

  it("reads milk fat printed as a percentage", () => {
    expect(parseNutritionLabel("Sut. Yog'liligi 3,2 %\nOqsil 2,9 g Uglevod 4,7 g")).toMatchObject({ fat: 3.2, protein: 2.9, carbs: 4.7 });
  });

  it("joins a name and its value that OCR split into two lines on one row", () => {
    const lines: OcrLine[] = [
      { text: "Пищевая ценность в 100 г", x: 10, y: 10, w: 400, h: 30 },
      { text: "Белки", x: 10, y: 60, w: 100, h: 30 },
      { text: "Жиры", x: 10, y: 100, w: 90, h: 30 },
      { text: "Углеводы", x: 10, y: 140, w: 150, h: 30 },
      { text: "3,0 г", x: 300, y: 62, w: 70, h: 28 },
      { text: "3,2 г", x: 300, y: 101, w: 70, h: 28 },
      { text: "4,7 г", x: 300, y: 141, w: 70, h: 28 },
    ];
    expect(parseNutritionLines(lines)).toMatchObject({ protein: 3, fat: 3.2, carbs: 4.7, guessed: false });
  });

  it("combines camera frames that agree", () => {
    const a = parseNutritionLabel("Белки 3,0 г Жиры 3,2 г")!;
    const b = parseNutritionLabel("Белки 3,0 г Жиры 3,2 г Углеводы 4,7 г")!;
    expect(combineReadings([a, b])).toMatchObject({ protein: 3, fat: 3.2 });
    expect(combineReadings([a, b])?.carbs).toBeUndefined();
    expect(combineReadings([a, b], true)?.carbs).toBe(4.7);
  });
});

describe("real label texts", () => {
  it("ignores the ingredients list, dates and shelf life", () => {
    expect(
      parseNutritionLabel(
        "Tarkibi: bug'doy uni, shakar, o'simlik yog'i, tuz, xamirturush.\nSaqlash muddati 6 oy\n12.03.2026\nOzuqaviy qiymati (100 g): oqsil – 7 g; yog' – 10 g; uglevod – 60 g.\nEnergiya qiymati: 358 kkal / 1498 kJ",
      ),
    ).toMatchObject({ protein: 7, fat: 10, carbs: 60, kcal: 358 });
  });

  it("reads a US-style panel per serving", () => {
    expect(
      parseNutritionLabel("NUTRITION FACTS\nServing size 30 g\nCalories 150\nTotal Fat 8g 10%\nSaturated Fat 1g 5%\nTrans Fat 0g\nSodium 160mg 7%\nTotal Carbohydrate 17g 6%\nDietary Fiber 1g\nTotal Sugars 1g\nProtein 2g"),
    ).toMatchObject({ protein: 2, fat: 8, carbs: 17, kcal: 150, per: "portion", portionGrams: 30 });
  });

  it("reads names with the unit before the value", () => {
    expect(parseNutritionLabel("Энергетическая ценность (калорийность) 100 г продукта: 255 ккал\nБелки, г 11.0 Жиры, г 1.3 Углеводы, г 49.5")).toMatchObject({ protein: 11, fat: 1.3, carbs: 49.5, kcal: 255 });
  });
});
