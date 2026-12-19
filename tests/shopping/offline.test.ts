import { expect, test } from "bun:test";
import { addDays, today } from "@shared/dates";
import { listAisles, tickIngredient } from "@shared/calc/shopping";
import type { ShoppingList } from "@shared/schemas";
import { createIngredient } from "@server/services/catalog/ingredients";
import { createMeal } from "@server/services/catalog/meals";
import { createRecipe } from "@server/services/catalog/recipes";
import { setSlot } from "@server/services/planning/plan";
import { getShoppingList, setShoppingCheck, setShoppingExclusion } from "@server/services/planning/shopping";

/** What the device computes offline from a list it kept, for the writes the server then gets. */
const exclude = (list: ShoppingList, entryId: number, excluded: boolean) => {
  const meals = list.meals.map((m) => (m.entryId === entryId ? { ...m, excluded } : m));
  return { ...list, meals, aisles: listAisles({ ...list, meals }) };
};
const check = (list: ShoppingList, ingredientId: number, checked: boolean) => {
  const bought = tickIngredient(list, ingredientId, checked);
  return { ...list, bought, aisles: listAisles({ ...list, bought }) };
};

// other test files share the database: only this file's ingredient is looked at
test("offline, a meal put in the list and a tick give the list the server gives", () => {
  const lentille = createIngredient({ name: "Lentille horsligne", aisle: "epicerie", kcal: 350, protein: 25, carbs: 50, fat: 1, fibre: 10, ciqualCode: null, source: "manual" });
  const meal = createMeal({ name: "Dahl horsligne", kind: "plat", status: "regular", notes: null });
  createRecipe({ mealId: meal.id, name: "Dahl", servings: 2, prepMin: 30, cookMin: null, restMin: null, steps: [], sourceUrl: null, lines: [{ ingredientId: lentille.id, quantity: 150, unit: "g", grams: 150, gramsEstimated: false, note: null, section: null }] });
  setSlot({ date: addDays(today(), 2), moment: "soir", servings: 4, entries: [{ mealId: meal.id }] });

  const ours = (l: ShoppingList) => l.aisles.flatMap((a) => a.items).find((i) => i.ingredientId === lentille.id);
  const kept = getShoppingList(7);
  const entry = kept.meals.find((m) => m.name === "Dahl horsligne")!;
  expect(entry.excluded).toBe(true); // a new meal starts out of the list
  expect(ours(kept)).toBeUndefined();

  // ticked in the shop without signal: the ingredients show, then the tick
  const shown = exclude(kept, entry.entryId, false);
  expect(ours(shown)).toMatchObject({ checked: false, totalGrams: 300, meals: ["Dahl horsligne"] });
  const ticked = check(shown, lentille.id, true);
  expect(ours(ticked)?.checked).toBe(true);

  // the writes go out once the signal is back: the server agrees
  setShoppingExclusion({ days: 7, entryId: entry.entryId, excluded: false });
  const server = setShoppingCheck({ days: 7, ingredientId: lentille.id, checked: true });
  expect(ours(server)).toEqual(ours(ticked));
  expect(ours(check(ticked, lentille.id, false))).toEqual(ours(setShoppingCheck({ days: 7, ingredientId: lentille.id, checked: false })));
});
