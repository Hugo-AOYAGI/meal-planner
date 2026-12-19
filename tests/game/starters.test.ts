/** Starters in the draw game: added at placement, following their main, rerolled with 🎲, dropped with ✕, then planned. */
import { beforeEach, expect, test } from "bun:test";
import { addDays, today } from "@shared/dates";
import { createIngredient } from "@server/services/catalog/ingredients";
import { createMeal, getMeal, listMeals } from "@server/services/catalog/meals";
import { createRecipe } from "@server/services/catalog/recipes";
import { act, startGame } from "@server/services/game/rules";
import { setGame, type Game } from "@server/services/game/store";
import { viewFor } from "@server/services/game/view";
import { getDays } from "@server/services/planning/plan";

const seeded = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

/** A meal with one 10-minute recipe, low in fibre. */
function seedMeal(name: string, kind: "plat" | "entree", status: "regular" | "idea" = "regular") {
  const meal = createMeal({ name, kind, status, notes: null });
  const food = createIngredient({ name: `Ingrédient jeu ${name}`, aisle: "autre", kcal: 600, protein: 20, carbs: 50, fat: 10, fibre: 1, ciqualCode: null, source: "manual" });
  createRecipe({
    mealId: meal.id,
    name,
    servings: 1,
    prepMin: 10, cookMin: null, restMin: null,
    steps: [],
    sourceUrl: null,
    lines: [{ ingredientId: food.id, quantity: 100, unit: "g", grams: 100, gramsEstimated: false, note: null, section: null }],
  });
  return meal;
}

for (let index = 1; index <= 12; index++) seedMeal(`Plat ${index}`, "plat");
for (let index = 1; index <= 3; index++) seedMeal(`Entrée ${index}`, "entree");

// other test files share the database and the library: this file plays on its own far-off days
let offset = 2000;
/** A solo plan game over 2 evenings, already at placement. */
function placedGame(): Game {
  offset += 30;
  const game = startGame({ player: "a", mode: "plan", options: { from: addDays(today(), offset), days: 2, moments: ["soir"] } }, seeded(offset));
  for (const card of game.hand.slice(0, 2)) act("a", { type: "pick", card: card.id });
  act("a", { type: "ready", ready: true });
  expect(game.phase).toBe("placing");
  return game;
}
const starterOf = (game: Game, index: number) => game.starters[game.matches[index]!.id];

/** Rerolls the first card's starter until it is `mealId` (after moving it off the second card if it is there). */
function rerollUntil(game: Game, mealId: number): void {
  if (starterOf(game, 1)?.id === mealId) act("a", { type: "starter", card: game.matches[1]!.id, change: "reroll" });
  // the library is shared with other test files: a full round of every starter is enough to reach it
  for (let attempt = 0; attempt < 50 && starterOf(game, 0)!.id !== mealId; attempt++) {
    act("a", { type: "starter", card: game.matches[0]!.id, change: "reroll" });
  }
  expect(starterOf(game, 0)!.id).toBe(mealId);
}

beforeEach(() => setGame(null));

test("placement gives each main a different starter, which follows its main when slots are swapped", () => {
  const game = placedGame();
  const [first, second] = [starterOf(game, 0), starterOf(game, 1)];
  expect(first && second).toBeTruthy();
  expect(first!.id).not.toBe(second!.id);
  const [slotA, slotB] = game.slots.map((slot) => `${slot.date}/${slot.moment}`) as [string, string];
  act("a", { type: "swap", a: slotA, b: slotB });
  const placement = viewFor(game, "a").placement;
  expect(placement[0]!.card.id).toBe(game.matches[1]!.id);
  expect(placement[0]!.starter).toEqual(second!);
});

test("🎲 shows another starter each time, never the other slot's, starting over once all were shown", () => {
  const game = placedGame();
  const card = game.matches[0]!.id;
  const other = starterOf(game, 1)!.id;
  const available = listMeals({ kind: "entree" }).length + listMeals({ kind: "entree", status: "idea" }).length - 1;
  const shown = [starterOf(game, 0)!.id];
  for (let roll = 0; roll < available + 1; roll++) {
    act("a", { type: "starter", card, change: "reroll" });
    shown.push(starterOf(game, 0)!.id);
  }
  expect(shown).not.toContain(other);
  // every starter left for this slot shows once before any comes back
  expect(new Set(shown.slice(0, available)).size).toBe(available);
  for (let index = 1; index < shown.length; index++) expect(shown[index]).not.toBe(shown[index - 1]);
});

test("✕ removes a starter for good; validating plans the others and turns a planned idea into a meal to try", () => {
  const idea = seedMeal("Radis-beurre", "entree", "idea");
  const game = placedGame();
  rerollUntil(game, idea.id);
  act("a", { type: "starter", card: game.matches[1]!.id, change: "drop" });
  expect(viewFor(game, "a").placement.map((p) => p.starter?.id ?? null)).toEqual([idea.id, null]);
  act("a", { type: "validate" });
  const [firstDay, secondDay] = getDays(game.options.from, 2).slots.filter((slot) => slot.moment === "soir");
  expect(firstDay!.entries.map((entry) => entry.mealKind)).toEqual(["entree", "plat"]);
  expect(firstDay!.entries[0]!.mealId).toBe(idea.id);
  expect(secondDay!.entries.map((entry) => entry.mealKind)).toEqual(["plat"]);
  expect(getMeal(idea.id).status).toBe("to_try");
});

test("an idea dropped 3 times with ✕ is deleted, and 🎲 alone never counts against it", () => {
  const idea = seedMeal("Melon", "entree", "idea");
  for (let game = 0; game < 3; game++) {
    const rolled = placedGame();
    rerollUntil(rolled, idea.id);
    act("a", { type: "starter", card: rolled.matches[0]!.id, change: "reroll" });
    act("a", { type: "abandon" });
  }
  expect(listMeals({ status: "idea" }).some((meal) => meal.id === idea.id)).toBe(true);
  for (let game = 0; game < 3; game++) {
    const dropped = placedGame();
    rerollUntil(dropped, idea.id);
    act("a", { type: "starter", card: dropped.matches[0]!.id, change: "drop" });
    act("a", { type: "abandon" });
  }
  expect(listMeals({ status: "idea" }).some((meal) => meal.id === idea.id)).toBe(false);
});

test("a quick game adds no starter", () => {
  const game = startGame({ player: "a", mode: "quick" }, seeded(5));
  act("a", { type: "pick", card: game.hand[0]!.id });
  act("a", { type: "ready", ready: true });
  expect(game.phase).toBe("placing");
  expect(game.starters).toEqual({});
});
