import { describe, expect, it } from "vitest";
import { createCustomFood, parseMeal } from "@ozginbol/core";
import { offToFood } from "../src/barcode";
import { EMPTY, adaptive, dayKey, frequentInputs, habitStats, mealForHour, quality, reducer, shiftDay, streak, summarize, targetsOf, tips, toCsv } from "../src/diary";

const profile = { sex: "male", age: 30, heightCm: 178, weightKg: 85, activity: "light", goal: "lose" } as const;
const today = dayKey();

describe("diary reducer", () => {
  it("adds parsed items into meals and summarizes", () => {
    let s = reducer(EMPTY, { type: "setProfile", profile });
    s = reducer(s, { type: "addItems", day: today, meal: "lunch", items: parseMeal("1 porsiya osh, achchiq-chuchuk").items });
    s = reducer(s, { type: "addItems", day: today, meal: "breakfast", items: parseMeal("2 ta tuxum").items });
    const sum = summarize(s, today);
    expect(sum.byMeal.lunch.map((e) => e.foodId)).toEqual(["osh", "achchiq_chuchuk"]);
    expect(sum.byMeal.breakfast).toHaveLength(1);
    const expected = parseMeal("1 porsiya osh, achchiq-chuchuk, 2 ta tuxum").total.kcal;
    expect(Math.abs(sum.food.kcal - expected)).toBeLessThanOrEqual(1);
    expect(targetsOf(s)!.calories).toBe(1950);
  });

  it("removes entries, tracks water and never goes negative", () => {
    let s = reducer(EMPTY, { type: "addItems", day: today, meal: "snack", items: parseMeal("1 olma").items });
    s = reducer(s, { type: "removeEntry", id: s.entries[0]!.id });
    expect(s.entries).toHaveLength(0);
    s = reducer(s, { type: "water", day: today, deltaMl: 250 });
    s = reducer(s, { type: "water", day: today, deltaMl: -500 });
    expect(s.water[today]).toBe(0);
  });

  it("weight updates the profile only for the latest day", () => {
    let s = reducer(EMPTY, { type: "setProfile", profile });
    s = reducer(s, { type: "weight", day: shiftDay(today, -10), kg: 90 });
    expect(s.profile!.weightKg).toBe(85);
    s = reducer(s, { type: "weight", day: today, kg: 84 });
    expect(s.profile!.weightKg).toBe(84);
    expect(s.weights.map((w) => w.kg)).toEqual([90, 84]);
  });

  it("workouts add burned calories to the budget", () => {
    let s = reducer(EMPTY, { type: "setProfile", profile });
    s = reducer(s, { type: "workout", day: today, exerciseId: "run", minutes: 30 });
    expect(summarize(s, today).burned).toBe(310); // (8.3 − 1) MET × 85 kg × 0.5 h
  });

  it("streak, frequent inputs, meal by hour and tips", () => {
    let s = EMPTY;
    for (const d of [0, -1, -2, -4]) s = reducer(s, { type: "addItems", day: shiftDay(today, d), meal: "lunch", items: parseMeal("1 ta somsa").items });
    expect(streak(s, today)).toBe(3);
    expect(frequentInputs(s)[0]).toBe("1 ta somsa");
    expect(mealForHour(8)).toBe("breakfast");
    expect(mealForHour(13)).toBe("lunch");
    expect(mealForHour(21)).toBe("dinner");
    s = reducer(s, { type: "setProfile", profile });
    s = reducer(s, { type: "addItems", day: today, meal: "dinner", items: parseMeal("1 lagan osh, 3 ta somsa").items });
    expect(tips(summarize(s, today), targetsOf(s), 20).length).toBeGreaterThan(0);
  });

  it("shiftDay crosses month boundaries", () => {
    expect(shiftDay("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("custom foods", () => {
  it("saves, replaces by name and removes user foods", () => {
    const food = createCustomFood({ name: "Agusha", per100: { kcal: 159, protein: 18, fat: 9, carbs: 2 } }, "u:a");
    let s = reducer(EMPTY, { type: "saveFood", food });
    s = reducer(s, { type: "saveFood", food: { ...food, id: "u:b" } });
    expect(s.customFoods.map((f) => f.id)).toEqual(["u:b"]);
    s = reducer(s, { type: "addItems", day: today, meal: "snack", items: parseMeal("200 g agusha", { extraFoods: s.customFoods }).items });
    expect(summarize(s, today).food.kcal).toBe(318);
    s = reducer(s, { type: "removeFood", id: "u:b" });
    expect(s.customFoods).toHaveLength(0);
  });

  it("maps an Open Food Facts product", () => {
    const f = offToFood("4600605000123", { product_name: "Kefir 1%", nutriments: { "energy-kcal_100g": 40, proteins_100g: 3, fat_100g: 1, carbohydrates_100g: 4 }, serving_quantity: 200 });
    expect(f).toMatchObject({ id: "off:4600605000123", per100: { kcal: 40, protein: 3, fat: 1, carbs: 4 }, portions: { dona: 200 } });
    expect(f!.ref).toContain("Open Food Facts");
    expect(offToFood("1", { product_name: "x", nutriments: {} })).toBeNull();
  });
});

describe("body measurements", () => {
  const profile = { sex: "male" as const, age: 30, heightCm: 178, weightKg: 85, activity: "light" as const, goal: "cut" as const };
  it("stores a measurement, updates weight and body fat used for targets", () => {
    let s = reducer(EMPTY, { type: "setProfile", profile });
    const before = targetsOf(s)!;
    s = reducer(s, { type: "measure", m: { day: dayKey(), neckCm: 39, waistCm: 92, weightKg: 84, bodyFatPct: 20.9 } });
    expect(s.measurements).toHaveLength(1);
    expect(s.profile!.bodyFatPct).toBe(20.9);
    expect(s.profile!.weightKg).toBe(84);
    expect(targetsOf(s)!.bmrFormula).toBe("katch");
    expect(before.bmrFormula).toBe("mifflin");
  });
  it("replaces the same day and keeps an older entry from overriding the profile", () => {
    let s = reducer(EMPTY, { type: "setProfile", profile });
    s = reducer(s, { type: "measure", m: { day: dayKey(), neckCm: 39, waistCm: 92, weightKg: 84, bodyFatPct: 20.9 } });
    s = reducer(s, { type: "measure", m: { day: dayKey(), neckCm: 39, waistCm: 91, weightKg: 84, bodyFatPct: 20.3 } });
    s = reducer(s, { type: "measure", m: { day: shiftDay(dayKey(), -14), neckCm: 39, waistCm: 96, weightKg: 88, bodyFatPct: 23 } });
    expect(s.measurements.map((m) => m.bodyFatPct)).toEqual([23, 20.3]);
    expect(s.profile!.bodyFatPct).toBe(20.3);
    s = reducer(s, { type: "removeMeasure", day: dayKey() });
    expect(s.measurements).toHaveLength(1);
  });
});

describe("habits and planning", () => {
  const profile = { sex: "male" as const, age: 30, heightCm: 178, weightKg: 85, activity: "light" as const, goal: "lose" as const };
  const today = dayKey();
  const yest = shiftDay(today, -1);
  const add = (s: typeof EMPTY, day: string, text: string, meal: "breakfast" | "lunch" = "lunch") =>
    reducer(s, { type: "addItems", day, meal, items: parseMeal(text).items });

  it("copies yesterday's meal into today", () => {
    let s = reducer(EMPTY, { type: "setProfile", profile });
    s = add(s, yest, "1 porsiya osh, 1 piyola choy");
    s = reducer(s, { type: "copyMeal", fromDay: yest, toDay: today, meal: "lunch" });
    const t = summarize(s, today);
    expect(t.byMeal.lunch.map((e) => e.foodId)).toEqual(["osh", "choy"]);
    expect(new Set(s.entries.map((e) => e.id)).size).toBe(s.entries.length);
  });

  it("saves favourite meals without duplicates", () => {
    let s = reducer(EMPTY, { type: "saveMeal", name: "Tushlik", text: "1 porsiya osh, achchiq-chuchuk" });
    s = reducer(s, { type: "saveMeal", name: "Yana", text: "1 porsiya osh, achchiq-chuchuk" });
    expect(s.savedMeals).toHaveLength(1);
    s = reducer(s, { type: "removeSavedMeal", id: s.savedMeals[0]!.id });
    expect(s.savedMeals).toHaveLength(0);
  });

  it("runs a fast and counts it for achievements", () => {
    let s = reducer(EMPTY, { type: "fastStart", at: 0, hours: 16 });
    expect(s.fasting.active?.hours).toBe(16);
    expect(s.settings.fastingHours).toBe(16);
    s = reducer(s, { type: "fastEnd", at: 17 * 3600000 });
    expect(s.fasting.active).toBeNull();
    expect(habitStats(s).fastsCompleted).toBe(1);
  });

  it("scores the day, tracks streaks and exports CSV", () => {
    let s = reducer(EMPTY, { type: "setProfile", profile });
    s = add(s, yest, "2 ta tuxum", "breakfast");
    s = add(s, today, "1 porsiya osh, 1 olma");
    s = reducer(s, { type: "steps", day: today, steps: 8432 });
    expect(s.steps[today]).toBe(8432);
    expect(quality(s, today)!.score).toBeGreaterThan(0);
    expect(quality(s, shiftDay(today, -5))).toBeNull();
    const h = habitStats(s, today);
    expect(h.bestStreak).toBe(2);
    const csv = toCsv(s).split("\n");
    expect(csv[0]).toContain("Kkal");
    expect(csv).toHaveLength(4);
    expect(adaptive(s)).toBeNull();
  });

  it("loads old saves without the new fields", () => {
    const old = { ...EMPTY } as Partial<typeof EMPTY>;
    delete old.settings;
    delete old.fasting;
    const s = reducer(EMPTY, { type: "load", state: old as typeof EMPTY });
    expect(s.settings.stepGoal).toBe(10000);
    expect(s.fasting.history).toEqual([]);
  });
});

describe("progress photos", () => {
  it("pairs first and latest photo per pose with weight change", async () => {
    const { reducer, EMPTY, photoPair } = await import("../src/diary");
    let s = reducer(EMPTY, { type: "addPhoto", photo: { day: "2026-10-01", uri: "a", pose: "front", weightKg: 82 } });
    s = reducer(s, { type: "addPhoto", photo: { day: "2026-11-12", uri: "c", pose: "front", weightKg: 78.4 } });
    s = reducer(s, { type: "addPhoto", photo: { day: "2026-10-20", uri: "b", pose: "front", weightKg: 80 } });
    s = reducer(s, { type: "addPhoto", photo: { day: "2026-10-20", uri: "s", pose: "side" } });
    const p = photoPair(s, "front");
    expect(p.before?.uri).toBe("a");
    expect(p.after?.uri).toBe("c");
    expect(p.days).toBe(42);
    expect(p.kg).toBe(-3.6);
    expect(photoPair(s, "side").after).toBeUndefined();
    const picked = photoPair(s, "front", undefined, s.photos.find((x) => x.uri === "b")!.id);
    expect(picked.kg).toBe(-2);
    s = reducer(s, { type: "removePhoto", id: s.photos[0]!.id });
    expect(s.photos).toHaveLength(3);
  });
  it("old saves load without photos and with Uzbek UI", async () => {
    const { reducer, EMPTY } = await import("../src/diary");
    const old = { ...EMPTY, settings: { reminders: true } } as unknown as typeof EMPTY;
    delete (old as Partial<typeof EMPTY>).photos;
    const s = reducer(EMPTY, { type: "load", state: old });
    expect(s.photos).toEqual([]);
    expect(s.settings.lang).toBe("uz");
    expect(s.settings.reminders).toBe(true);
  });
});

describe("my products library", () => {
  it("lists own, pinned and recent foods with last grams, and finds barcodes", async () => {
    const { EMPTY, reducer: reduce, myLibrary, findByBarcode, itemFor } = await import("../src/diary");
    const { createCustomFood, getFood } = await import("@ozginbol/core");
    let s = reduce(EMPTY, { type: "saveFood", food: { ...createCustomFood({ name: "Agusha tvorog", per100: { kcal: 100, protein: 9, fat: 3.5, carbs: 7 } }), id: "bc:4600", barcode: "4600" } });
    s = reduce(s, { type: "pin", id: "olma", on: true });
    const osh = getFood("osh")!;
    s = reduce(s, { type: "addItems", day: "2026-11-29", meal: "lunch", items: [itemFor(osh, 280)] });
    const lib = myLibrary(s);
    expect(lib.find((l) => l.food.id === "osh")).toMatchObject({ lastGrams: 280, mine: false });
    expect(lib[0]!.mine).toBe(true);
    expect(lib.map((l) => l.food.id)).toEqual(expect.arrayContaining(["bc:4600", "olma", "osh"]));
    expect(findByBarcode(s, "4600")?.name.uz).toBe("Agusha tvorog");
    const it = itemFor(s.customFoods[0]!, 150);
    expect(it.nutrition.kcal).toBe(150);
    expect(it.nutrition.protein).toBe(13.5);
  });
});
