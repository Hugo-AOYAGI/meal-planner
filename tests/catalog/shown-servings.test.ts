import { expect, test } from "bun:test";
import { addDays, today } from "@shared/dates";
import { createMeal, getMeal } from "@server/services/catalog/meals";
import { createRecipe, getRecipe, setShownServings, updateRecipe } from "@server/services/catalog/recipes";
import { getDays, setSlot } from "@server/services/planning/plan";

test("a recipe remembers how many people it is shown for, apart from its base servings and the plan", () => {
  const date = addDays(today(), 60); // a day no other test plans
  const meal = createMeal({ name: "Bûche", kind: "dessert", status: "regular", notes: null });
  const input = { mealId: meal.id, servings: 6, prepMin: null, cookMin: null, restMin: null, steps: [], sourceUrl: null, lines: [] };
  const recipe = createRecipe({ ...input, name: "Bûche" });
  const other = createRecipe({ ...input, name: "Bûche glacée" });
  expect(recipe.shownServings).toBeNull();
  setSlot({ date, moment: "soir", servings: 2, entries: [{ mealId: meal.id }] });
  const slot = () => getDays(date, 1).slots.find((s) => s.moment === "soir")!;

  setShownServings(recipe.id, 8);
  expect(getMeal(meal.id).recipes.map((r) => r.shownServings)).toEqual([8, null]);
  expect(getRecipe(recipe.id).servings).toBe(6);
  expect(slot().servings).toBe(2);

  setSlot({ date, moment: "soir", servings: 3 });
  updateRecipe(recipe.id, { name: "Bûche au chocolat" });
  expect(getRecipe(recipe.id).shownServings).toBe(8);
  expect(getRecipe(other.id).shownServings).toBeNull();
});
