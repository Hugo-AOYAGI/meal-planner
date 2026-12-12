import type { GameCard } from "@shared/schemas";
import { deleteMeal, getMeal, updateMeal } from "../catalog/meals";
import { applySuggestions } from "../planning/draw";
import { eatLeftover } from "../fridge/leftovers";
import { applySlot } from "../planning/plan";
import { anotherStarter, assignStarters } from "../planning/starters";
import { AppError } from "../support/errors";
import { slotKey } from "./deal";
import { countIdeaRefusal, removeFromReserve, type Game } from "./store";

/** An assistant idea refused this many times is dropped. */
const IDEA_REFUSALS_MAX = 3;

/** Counts a refusal of `mealId` when it is an assistant idea, and deletes the idea once refused too often. */
function refuseIdea(mealId: number): void {
  const meal = getMeal(mealId);
  if (meal.status === "idea" && countIdeaRefusal(meal.id) >= IDEA_REFUSALS_MAX) deleteMeal(meal.id);
}

/** A card refused in catch-up is not dealt again in this game; an assistant idea refused too often is deleted. */
export function refuse(game: Game, card: GameCard): void {
  game.refused.push(...card.meals.map((m) => m.id));
  if (card.tag === "new") refuseIdea(card.meals[0]!.id);
}

/** The placed cards, each with its slot. */
function placedCards(game: Game) {
  const byId = new Map(game.matches.map((c) => [c.id, c]));
  return game.slots.flatMap((slot) => {
    const card = byId.get(game.placement[slotKey(slot)] ?? "");
    return card ? [{ slot, card }] : [];
  });
}

/** Gives the placed mains of a plan game the household's starters; a leftover never gets one. */
export function placeStarters(game: Game): void {
  game.starters = {};
  if (game.mode !== "plan") return;
  const cooked = placedCards(game).filter(({ card }) => card.tag !== "leftover");
  const assigned = assignStarters(
    cooked.map(({ slot, card }) => ({ slot, mealIds: card.meals.map((m) => m.id) })),
    game.random,
  );
  for (const { slot, card } of cooked) {
    const starter = assigned.get(slotKey(slot));
    if (starter) game.starters[card.id] = starter;
  }
}

/**
 * The 🎲 and ✕ on a placed starter. `reroll` swaps it for another one (it never counts as a refusal);
 * `drop` removes it for good and counts a refusal of an assistant idea.
 */
export function changeStarter(game: Game, cardId: string, change: "reroll" | "drop"): void {
  const current = game.starters[cardId];
  const placed = placedCards(game).find(({ card }) => card.id === cardId);
  if (!current || !placed) throw new AppError("Ce plat n’a pas d’entrée.");
  if (change === "drop") {
    delete game.starters[cardId];
    refuseIdea(current.id);
    return;
  }
  const others = Object.values(game.starters).map((starter) => starter.id);
  const { starter, startedOver } = anotherStarter(placed.slot, others, game.starterSkipped, game.random);
  if (!starter) return;
  game.starterSkipped = startedOver ? [current.id] : [...game.starterSkipped, current.id];
  game.starters[cardId] = starter;
}

/**
 * Writes the placed matches and their starters into the plan, all or none (a slot changed meanwhile refuses the
 * whole set). Planned assistant ideas become meals to try; planned reserve cards leave the reserve.
 */
export function validate(game: Game): void {
  const placed = placedCards(game);
  // a leftover is eaten from the fridge: it takes the main's place (starter and dessert stay); the other cards are planned as drawn
  const cooked = placed
    .filter(({ card }) => card.tag !== "leftover")
    .map(({ slot, card }) => {
      const starter = game.starters[card.id];
      return { slot, card, meals: starter ? [...card.meals, starter] : card.meals };
    });
  if (cooked.length) applySuggestions(cooked.map(({ slot, meals }) => ({ ...slot, meals })));
  for (const { slot, card } of placed) {
    if (card.tag !== "leftover" || !card.leftoverId) continue;
    applySlot({ date: slot.date, moment: slot.moment, entries: slot.kept });
    eatLeftover(card.leftoverId, slot);
  }
  for (const { meals } of cooked) {
    for (const { id } of meals) if (getMeal(id).status === "idea") updateMeal(id, { status: "to_try" });
  }
  removeFromReserve(cooked.map(({ card }) => card.meals[0]!.id));
  game.phase = "done";
}
