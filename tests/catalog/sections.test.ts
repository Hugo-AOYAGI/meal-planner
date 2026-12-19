import { expect, test } from "bun:test";
import { lineSections, mergeLines, stepSections, stepTitle } from "@shared/calc/sections";
import { totalMinutes } from "@shared/calc/times";
import { createIngredient } from "@server/services/catalog/ingredients";
import { createMeal } from "@server/services/catalog/meals";
import { createRecipe, updateRecipe } from "@server/services/catalog/recipes";
import { db } from "@server/db";
import { recipe as recipeTable } from "@server/db/schema";
import { eq } from "drizzle-orm";

const ingredient = (name: string) =>
  createIngredient({ name, aisle: "epicerie", kcal: 400, protein: 0, carbs: 100, fat: 0, fibre: 0, ciqualCode: null, source: "manual" });
const line = (ingredientId: number, quantity: number | null, section: string | null, note: string | null = null) =>
  ({ ingredientId, quantity, unit: quantity === null ? "" : "g", grams: quantity ?? 0, gramsEstimated: false, note, section });
const base = { servings: 4, prepMin: null, cookMin: null, restMin: null, steps: [], sourceUrl: null, lines: [] };

test("steps split at their titles; a recipe without titles is one section", () => {
  expect(stepTitle("# Caramel")).toBe("Caramel");
  expect(stepTitle("#")).toBeNull();
  expect(stepTitle("Cuire le caramel")).toBeNull();
  expect(stepSections(["Cuire", "Servir"])).toEqual([{ title: null, items: ["Cuire", "Servir"] }]);
  expect(stepSections(["Peser", "# Caramel", "Cuire", "#Biscuit", "Monter"])).toEqual([
    { title: null, items: ["Peser"] },
    { title: "Caramel", items: ["Cuire"] },
    { title: "Biscuit", items: ["Monter"] },
  ]);
  expect(stepSections([])).toEqual([]);
});

test("ingredients show by element or summed, and the split does not change nutrition", () => {
  const sucre = ingredient("Sucre sections");
  const noix = ingredient("Noix sections");
  const meal = createMeal({ name: "Bûche sections", kind: "dessert", status: "regular", notes: null });
  const split = createRecipe({
    ...base, mealId: meal.id, name: "Par élément",
    lines: [line(noix.id, 20, null), line(sucre.id, 150, "Caramel", "à sec"), line(sucre.id, 40, "Biscuit"), line(sucre.id, null, "Mousse", "une pincée")],
  });
  expect(lineSections(split.lines).map((s) => [s.title, s.items.length])).toEqual([["Caramel", 1], ["Biscuit", 1], ["Mousse", 1], [null, 1]]);
  const merged = mergeLines(split.lines);
  expect(merged.map((l) => [l.ingredient.name, l.quantity, l.unit, l.grams, l.note])).toEqual([
    ["Noix sections", 20, "g", 20, null],
    ["Sucre sections", 190, "g", 190, null],
  ]);
  const whole = createRecipe({ ...base, mealId: meal.id, name: "D'un bloc", lines: [line(noix.id, 20, null), line(sucre.id, 190, null)] });
  expect(split.nutrition.perPerson).toEqual(whole.nutrition.perPerson);
  const unknown = split.lines.map((l) => (l.section === "Biscuit" ? { ...l, grams: null } : l));
  expect(mergeLines(unknown)[1]!.grams).toBeNull();
});

test("the total time is the sum of work, cooking and rest, and follows them", () => {
  expect(totalMinutes({ prepMin: null, cookMin: null, restMin: null })).toBeNull();
  const meal = createMeal({ name: "Palets temps", kind: "dessert", status: "regular", notes: null });
  const recipe = createRecipe({ ...base, mealId: meal.id, name: "Palets", prepMin: 20, cookMin: 25, restMin: 120 });
  expect(recipe.durationMin).toBe(165);
  expect(updateRecipe(recipe.id, { restMin: null }).durationMin).toBe(45);
  expect(updateRecipe(recipe.id, { name: "Palets bretons" })).toMatchObject({ prepMin: 20, durationMin: 45 });
});

test("editing an older recipe that has only a total keeps it", () => {
  const meal = createMeal({ name: "Ancienne durée", kind: "plat", status: "regular", notes: null });
  const recipe = createRecipe({ ...base, mealId: meal.id, name: "Ancienne" });
  db.update(recipeTable).set({ durationMin: 35 }).where(eq(recipeTable.id, recipe.id)).run();
  expect(updateRecipe(recipe.id, { name: "Renommée", prepMin: null, cookMin: null, restMin: null }).durationMin).toBe(35);
  expect(updateRecipe(recipe.id, { prepMin: 10, cookMin: 15 }).durationMin).toBe(25);
});
