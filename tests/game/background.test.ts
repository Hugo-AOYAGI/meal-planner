import { expect, test } from "bun:test";
import { classifyExtras, pendingJobs } from "@server/agent/background";
import { addShoppingExtra } from "@server/services/planning/shopping";
import { createMeal, listMeals } from "@server/services/catalog/meals";
import { createRecipe, updateRecipe } from "@server/services/catalog/recipes";

test("background jobs ask for missing durations and for ideas until the stock is full", () => {
  const meal = createMeal({ name: "Sans durée", kind: "plat", status: "regular", notes: null });
  const recipe = createRecipe({ mealId: meal.id, name: "Sans durée", servings: 2, prepMin: null, cookMin: null, restMin: null, steps: ["Cuire"], sourceUrl: null, lines: [] });
  // other test files share the database: only this recipe and the idea count are checked
  const job = (name: string) => pendingJobs().find((j) => j.name === name);
  expect(job("durations")!.prompt).toContain(`recette ${recipe.id} `);
  const ideas = listMeals({ status: "idea", kind: "plat" }).length;
  expect(job("ideas")!.prompt).toContain(`Prépare ${3 - ideas} idée(s)`);

  updateRecipe(recipe.id, { prepMin: 20 });
  for (const name of ["A", "B", "C"]) createMeal({ name, kind: "plat", status: "idea", notes: null });
  expect(job("durations")?.prompt ?? "").not.toContain(`recette ${recipe.id} `);
  expect(job("ideas")).toBeUndefined();
});

test("starter ideas have their own stock, which does not fill the dish ideas' one", () => {
  const job = (name: string) => pendingJobs().find((j) => j.name === name);
  const starterIdeas = () => listMeals({ status: "idea", kind: "entree" }).length;
  const dishIdeas = listMeals({ status: "idea", kind: "plat" }).length;
  if (starterIdeas() < 2) expect(job("starter-ideas")!.prompt).toContain(`Prépare ${2 - starterIdeas()} idée(s) d'entrée`);
  for (const name of ["Radis-beurre stock", "Melon stock"]) createMeal({ name, kind: "entree", status: "idea", notes: null });
  expect(job("starter-ideas")).toBeUndefined();
  expect(listMeals({ status: "idea", kind: "plat" }).length).toBe(dishIdeas);
  if (dishIdeas < 3) expect(job("ideas")!.prompt).toContain(`Prépare ${3 - dishIdeas} idée(s) de plat`);
});

test("hand-added lines the ingredients cannot place are sorted into aisles by one question to the assistant", async () => {
  const [lait] = addShoppingExtra({ label: "Lait d'avoine" }).slice(-1);
  const [piles] = addShoppingExtra({ label: "Piles AA" }).slice(-1);
  let asked = "";
  await classifyExtras(async (prompt) => {
    asked = prompt;
    return `Voici : {"${lait!.id}": "cremerie", "${piles!.id}": "rayon inconnu"}`;
  });
  expect(asked).toContain(`${lait!.id} : Lait d'avoine`);
  const extras = addShoppingExtra({ label: "Riz" }); // reads them back
  expect(extras.find((e) => e.id === lait!.id)!.aisle).toBe("cremerie");
  expect(extras.find((e) => e.id === piles!.id)!.aisle).toBe("autre");
});
