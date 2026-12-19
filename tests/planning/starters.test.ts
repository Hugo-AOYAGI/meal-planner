/** Starters added by the draw: the plain rules (quota, ranking, weekday lunch) and `drawWeek` end to end. */
import { afterEach, describe, expect, test } from "bun:test";
import { addDays, mondayOf, today } from "@shared/dates";
import { fitsQuota, fitsSlot, pickStarter, rankSlots, starterNeed } from "@server/services/calc/starters";
import { createIngredient } from "@server/services/catalog/ingredients";
import { createMeal, listMeals } from "@server/services/catalog/meals";
import { createRecipe } from "@server/services/catalog/recipes";
import { drawWeek, factsOf, redrawSlot, suggestMeals } from "@server/services/planning/draw";
import { setSlot } from "@server/services/planning/plan";
import { updateSettings } from "@server/services/support/settings";

const seeded = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
// other test files share the database: this file plans on its own far-off weeks
const monday = mondayOf(addDays(today(), 3000));

describe("starter rules", () => {
  test("the quota holds over every 7 days that contain the new starter", () => {
    expect(fitsQuota(monday, [], 2)).toBe(true);
    expect(fitsQuota(monday, [addDays(monday, 3)], 2)).toBe(true);
    expect(fitsQuota(monday, [addDays(monday, 3), addDays(monday, 5)], 2)).toBe(false);
    // 6 days before is in a shared window, 7 days before is not
    expect(fitsQuota(monday, [addDays(monday, -6), addDays(monday, 6)], 2)).toBe(true);
    expect(fitsQuota(monday, [addDays(monday, -6), addDays(monday, -1)], 2)).toBe(false);
    expect(fitsQuota(monday, [addDays(monday, -7), addDays(monday, -8)], 2)).toBe(true);
    expect(fitsQuota(monday, [], 0)).toBe(false);
  });

  test("mains short of fibre come first, light ones next, unknown ones last", () => {
    expect(starterNeed({ fibre: 0, kcal: 400 })).toBe(1.5);
    expect(starterNeed({ fibre: 5, kcal: 700 })).toBe(0.5);
    expect(starterNeed({ fibre: 12, kcal: 700 })).toBe(0);
    expect(starterNeed(undefined)).toBe(0);
    const ranked = rankSlots(
      [
        { name: "riche", main: { fibre: 12, kcal: 700 } },
        { name: "inconnu" },
        { name: "pauvre", main: { fibre: 1, kcal: 700 } },
        { name: "léger", main: { fibre: 8, kcal: 300 } },
      ],
      seeded(1),
    );
    expect(ranked.map((slot) => slot.name).slice(0, 2)).toEqual(["pauvre", "léger"]);
  });

  test("a weekday lunch only takes quick starters; evenings and weekends take any", () => {
    const wednesday = addDays(monday, 2);
    const saturday = addDays(monday, 5);
    expect(fitsSlot({ date: wednesday, moment: "midi" }, 15)).toBe(true);
    expect(fitsSlot({ date: wednesday, moment: "midi" }, 45)).toBe(false);
    expect(fitsSlot({ date: wednesday, moment: "midi" }, null)).toBe(false);
    expect(fitsSlot({ date: wednesday, moment: "soir" }, 45)).toBe(true);
    expect(fitsSlot({ date: saturday, moment: "midi" }, 45)).toBe(true);
  });

  test("an excluded or too long starter is never drawn", () => {
    const candidate = (id: number, durationMin: number) => ({ id, kind: "entree" as const, status: "regular" as const, lastCooked: null, durationMin });
    const lunch = { date: addDays(monday, 1), moment: "midi" as const };
    const pool = [candidate(1, 45), candidate(2, 10), candidate(3, 5)];
    for (let seed = 1; seed < 20; seed++) {
      expect(pickStarter(lunch, pool, new Set([3]), today(), seeded(seed))!.id).toBe(2);
    }
    expect(pickStarter(lunch, pool, new Set([2, 3]), today(), seeded(1))).toBeUndefined();
  });
});

/** A meal whose first recipe has `fibre` g of fibre and `kcal` kcal per person. */
function mealWith(name: string, kind: "plat" | "entree", fibre: number, kcal: number, durationMin: number) {
  const meal = createMeal({ name, kind, status: "regular", notes: null });
  const food = createIngredient({ name: `Ingrédient ${name}`, aisle: "autre", kcal, protein: 20, carbs: 20, fat: 5, fibre, ciqualCode: null, source: "manual" });
  createRecipe({
    mealId: meal.id,
    name,
    servings: 1,
    prepMin: durationMin, cookMin: null, restMin: null,
    steps: [],
    sourceUrl: null,
    lines: [{ ingredientId: food.id, quantity: 100, unit: "g", grams: 100, gramsEstimated: false, note: null, section: null }],
  });
  return meal;
}

mealWith("Pâtes carbonara", "plat", 1, 700, 20);
mealWith("Croque-monsieur", "plat", 2, 700, 15);
for (let index = 1; index <= 5; index++) mealWith(`Plat riche ${index}`, "plat", 15, 700, 30);
const starters = [1, 2, 3, 4].map((index) => mealWith(`Entrée tirage ${index}`, "entree", 3, 100, 10));

/** Fibre and kcal of a main, its parts summed; undefined when one part is unknown (as the draw counts them). */
function nutrientsOf(mealIds: number[]) {
  const parts = mealIds.map((id) => factsOf([id]).get(id)?.nutrients);
  if (parts.some((part) => !part)) return undefined;
  return { fibre: parts.reduce((sum, part) => sum + part!.fibre, 0), kcal: parts.reduce((sum, part) => sum + part!.kcal, 0) };
}

/** The evenings of the week starting `week`: their main and starter. */
function evenings(week: string) {
  return drawWeek(week, seeded(7)).slots
    .filter((slot) => slot.moment === "soir")
    .map((slot) => ({
      date: slot.date,
      mains: slot.entries.filter((entry) => entry.mealKind !== "entree").map((entry) => entry.mealId),
      starter: slot.entries.find((entry) => entry.mealKind === "entree")?.mealId,
    }));
}

describe("drawWeek", () => {
  afterEach(() => updateSettings({ startersPerWeek: 2 }));

  test("an empty week gets exactly the quota, on the mains shortest of fibre, all different", () => {
    const week = evenings(addDays(monday, 7 * 10));
    const withStarter = week.filter((evening) => evening.starter);
    expect(withStarter).toHaveLength(2);
    expect(new Set(withStarter.map((evening) => evening.starter)).size).toBe(2);
    // the library also holds other files' meals: compare needs rather than names
    const needs = (withStarter: boolean) =>
      week.filter((evening) => !!evening.starter === withStarter).map((evening) => starterNeed(nutrientsOf(evening.mains)));
    expect(Math.min(...needs(true))).toBeGreaterThanOrEqual(Math.max(...needs(false)));
  });

  test("a starter already planned in the week counts towards the quota", () => {
    const week = addDays(monday, 7 * 20);
    setSlot({ date: addDays(week, 3), moment: "midi", entries: [{ mealId: starters[0]!.id }] });
    const drawn = evenings(week).filter((evening) => evening.starter);
    expect(drawn).toHaveLength(1);
    expect(drawn[0]!.starter).not.toBe(starters[0]!.id);
  });

  test("a quota of 0 adds no starter", () => {
    updateSettings({ startersPerWeek: 0 });
    expect(evenings(addDays(monday, 7 * 30)).filter((evening) => evening.starter)).toHaveLength(0);
  });

  test("redrawing one slot and previewing suggestions add no starter", () => {
    const week = addDays(monday, 7 * 40);
    const date = addDays(week, 2);
    const redrawn = redrawSlot(date, "soir", seeded(3)).slots.find((slot) => slot.date === date && slot.moment === "soir")!;
    expect(redrawn.entries.some((entry) => entry.mealKind === "entree")).toBe(false);
    const previews = suggestMeals({ date: week, days: 7, moments: ["soir"], status: "all", replace: false }, seeded(3));
    const starterIds = new Set([...listMeals({ kind: "entree" }), ...listMeals({ kind: "entree", status: "idea" })].map((meal) => meal.id));
    expect(previews.flatMap((suggestion) => suggestion.meals).some((meal) => starterIds.has(meal.id))).toBe(false);
  });
});
