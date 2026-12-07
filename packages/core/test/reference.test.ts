import { describe, expect, it } from "vitest";
import {
  FOODS, RECIPES, bmr, bmrKatch, bodyComposition, caloriesBurned, computeRecipe, computeTargets, getFood, navyBodyFat,
} from "../src";

/**
 * Hand-checked reference values. Each expected number can be reproduced on a
 * calculator from the formula in the comment, so the app's numbers stay explainable.
 */

// Official DoD (DoDI 1308.3) inch form of the US Navy tape method: an independent check of the metric form.
const L = Math.log10;
const inch = (cm: number) => cm / 2.54;
const dodMale = (h: number, neck: number, waist: number) => 86.01 * L(inch(waist - neck)) - 70.041 * L(inch(h)) + 36.76;
const dodFemale = (h: number, neck: number, waist: number, hip: number) =>
  163.205 * L(inch(waist + hip - neck)) - 97.684 * L(inch(h)) - 78.387;

describe("US Navy body fat (Hodgdon & Beckett 1984)", () => {
  it("matches hand calculation, metric form with log10 and centimetres", () => {
    // 495 / (1.0324 − 0.19077·log10(85−38) + 0.15456·log10(175)) − 450 = 16.9
    expect(navyBodyFat({ sex: "male", heightCm: 175, weightKg: 75, neckCm: 38, waistCm: 85 })).toBe(16.9);
    // 495 / (1.29579 − 0.35004·log10(72+98−32) + 0.221·log10(165)) − 450 = 27.4
    expect(navyBodyFat({ sex: "female", heightCm: 165, weightKg: 60, neckCm: 32, waistCm: 72, hipCm: 98 })).toBe(27.4);
  });

  it("agrees with the official inch formula within 0.5 percentage points", () => {
    for (const [h, n, w] of [[175, 38, 85], [178, 40, 95], [180, 37, 78], [170, 42, 110], [190, 41, 100]] as const)
      expect(Math.abs(navyBodyFat({ sex: "male", heightCm: h, weightKg: 80, neckCm: n, waistCm: w }) - dodMale(h, n, w))).toBeLessThan(0.5);
    for (const [h, n, w, hip] of [[165, 32, 72, 98], [160, 34, 90, 110], [168, 31, 66, 92], [155, 33, 80, 104]] as const)
      expect(
        Math.abs(navyBodyFat({ sex: "female", heightCm: h, weightKg: 60, neckCm: n, waistCm: w, hipCm: hip }) - dodFemale(h, n, w, hip)),
      ).toBeLessThan(0.5);
  });

  it("uses the hip only for women", () => {
    const m = { sex: "male", heightCm: 175, weightKg: 75, neckCm: 38, waistCm: 85 } as const;
    expect(navyBodyFat({ ...m, hipCm: 100 })).toBe(navyBodyFat(m));
  });

  it("derives fat mass, lean mass and the Deurenberg BMI estimate", () => {
    const b = bodyComposition({ sex: "male", age: 25, heightCm: 180, weightKg: 80, neckCm: 39, waistCm: 86 });
    expect(b.fatMassKg).toBe(Math.round(80 * b.bodyFatPct * 10 / 100) / 10);
    expect(b.leanMassKg).toBe(Math.round((80 - b.fatMassKg) * 10) / 10);
    // BMI 24.69 → 1.2·24.69 + 0.23·25 − 10.8 − 5.4 = 19.2
    expect(b.bmiEstimatePct).toBe(19.2);
    expect(b.waistToHeight).toBe(0.48);
  });
});

describe("energy expenditure", () => {
  it("Mifflin-St Jeor", () => {
    expect(bmr({ sex: "male", age: 25, heightCm: 180, weightKg: 80 })).toBe(1805); // 800 + 1125 − 125 + 5
    expect(bmr({ sex: "female", age: 30, heightCm: 165, weightKg: 60 })).toBe(1320); // 600 + 1031.25 − 150 − 161
  });

  it("Katch-McArdle uses the same rounded lean mass the steps show", () => {
    // 88 kg at 22.9% → lean 67.8 kg → 370 + 21.6 × 67.8 = 1834.5 → 1834
    expect(bmrKatch(88, 22.9)).toBe(1834);
    const t = computeTargets({ sex: "male", age: 25, heightCm: 180, weightKg: 88, activity: "light", goal: "lose", bodyFatPct: 22.9 });
    expect(t.steps[0]).toContain("67.8 kg");
    expect(t.steps[0]).toContain("= 1834 kkal");
    expect(t.tdee).toBe(Math.round(1834 * 1.375));
  });

  it("TDEE, deficit and macros add up", () => {
    const t = computeTargets({ sex: "male", age: 25, heightCm: 180, weightKg: 80, activity: "moderate", goal: "lose" });
    expect(t.tdee).toBe(2798); // 1805 × 1.55
    expect(t.calories).toBe(2250); // 2798 − 0.5 × 7700 / 7 = 2248 → nearest 10
    expect(t.protein).toBe(144); // 1.8 g/kg × 80
    expect(t.fat).toBe(72); // 0.9 g/kg × 80
    expect(Math.abs(t.protein * 4 + t.fat * 9 + t.carbs * 4 - t.calories)).toBeLessThanOrEqual(4);
    expect(t.fiber).toBe(32); // 14 g per 1000 kcal
  });

  it("macros match calories for every goal", () => {
    for (const goal of ["cut", "lose", "maintain", "gain", "recomp"] as const)
      for (const sex of ["male", "female"] as const) {
        const t = computeTargets({ sex, age: 30, heightCm: 170, weightKg: 70, activity: "light", goal });
        expect(Math.abs(t.protein * 4 + t.fat * 9 + t.carbs * 4 - t.calories)).toBeLessThanOrEqual(6);
      }
  });

  it("counts only the extra calories of a workout (net MET)", () => {
    // Walking 3.5 MET, 70 kg, 1 h: (3.5 − 1) × 70 = 175 kcal; the resting 70 kcal are already in BMR.
    expect(caloriesBurned("walk", 70, 60)).toBe(175);
    expect(caloriesBurned("run", 80, 30)).toBe(292); // (8.3 − 1) × 80 × 0.5
  });
});

describe("food values", () => {
  it("raw ingredients match USDA SR Legacy", () => {
    const usda: Record<string, number> = { x_un: 364, x_guruch: 360, x_mol: 215, x_qoy: 282, x_yog: 884, x_sabzi: 41, x_piyoz: 40, x_qalampir: 31, x_noxat: 378, x_tuxum: 143 };
    for (const [id, kcal] of Object.entries(usda)) expect(getFood(id)!.per100.kcal, id).toBe(kcal);
  });

  it("cooked foods use cooked values", () => {
    expect(getFood("tovuq")!.per100).toMatchObject({ kcal: 239, protein: 27.3, fat: 13.6 }); // USDA 05009, roasted
    expect(getFood("shakar")!.per100.kcal).toBe(387); // USDA 19335
  });

  it("osh per 100 g = Σ ingredients ÷ cooked weight", () => {
    // rice 3600 + beef 2150 + oil 2210 + carrot 410 + onion 100 + chickpeas 378 + garlic 89.4 = 8937 kcal ÷ 46
    expect(computeRecipe(RECIPES.osh!, getFood).kcal).toBe(194);
    expect(getFood("osh")!.per100.kcal).toBe(194);
  });

  it("every food's calories agree with its macros (Atwater 4/9/4)", () => {
    for (const f of FOODS) {
      const p = f.per100;
      if (f.id === "pivo" || p.kcal < 100) continue; // alcohol (7 kcal/g) and watery produce, where fiber dominates
      const atwater = p.protein * 4 + p.fat * 9 + p.carbs * 4;
      expect(Math.abs(p.kcal - atwater) / p.kcal, f.id).toBeLessThan(0.12); // fiber is inside USDA carbs but gives ~2 kcal/g
    }
  });
});
