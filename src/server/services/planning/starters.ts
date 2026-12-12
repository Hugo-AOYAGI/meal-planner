/**
 * Starters added by the draw: up to the household's quota per rolling week, on the slots whose main
 * needs one most (see `calc/starters`).
 */
import type { Moment } from "@shared/constants";
import { addDays, daysBetween, today } from "@shared/dates";
import type { Suggestion } from "@shared/schemas";
import type { Random } from "../calc/draw";
import { STARTER_WINDOW_DAYS, fitsQuota, pickStarter, rankSlots, type MainNutrients, type StarterCandidate } from "../calc/starters";
import { listMeals } from "../catalog/meals";
import { getSettings } from "../support/settings";
import { factsOf } from "./draw";
import { getDays } from "./plan";

export interface SlotRef {
  date: string;
  moment: Moment;
}
export interface StarterRef {
  id: number;
  name: string;
}

const slotKey = (slot: SlotRef) => `${slot.date}/${slot.moment}`;

/**
 * Chooses starters for freshly drawn mains, within the household's quota.
 *
 * Args:
 *   placed: each slot with the meal ids of its main.
 *   random: the draw's random source.
 *
 * Returns:
 *   The starter of each slot that gets one, by `date/moment` key.
 */
export function assignStarters(placed: { slot: SlotRef; mealIds: number[] }[], random: Random = Math.random): Map<string, StarterRef> {
  const assigned = new Map<string, StarterRef>();
  const perWeek = getSettings().startersPerWeek;
  if (!perWeek || !placed.length) return assigned;

  const { candidates, planned } = startersAround(placed.map((entry) => entry.slot.date));
  const mainFacts = factsOf(placed.flatMap((entry) => entry.mealIds));
  const ranked = rankSlots(
    placed.map((entry) => ({ ...entry, main: mainNutrients(entry.mealIds, mainFacts) })),
    random,
  );
  const starterDates = planned.map((entry) => entry.date);
  const excluded = new Set(planned.map((entry) => entry.mealId));
  for (const { slot } of ranked) {
    if (!fitsQuota(slot.date, starterDates, perWeek)) continue;
    const starter = pickStarter(slot, candidates, excluded, today(), random);
    if (!starter) continue;
    starterDates.push(slot.date);
    excluded.add(starter.id);
    assigned.set(slotKey(slot), { id: starter.id, name: starter.name });
  }
  return assigned;
}

/**
 * Another starter for a slot that has one, for the 🎲 at placement. Starters already set aside are skipped
 * until none is left, then they may come back.
 *
 * Args:
 *   slot: the slot.
 *   excluded: the starter shown and the other starters of the same draw.
 *   setAside: starters set aside earlier in this draw.
 *   random: the draw's random source.
 *
 * Returns:
 *   The new starter (undefined when no other one fits) and whether `setAside` had to be emptied to find it.
 */
export function anotherStarter(
  slot: SlotRef,
  excluded: number[],
  setAside: number[],
  random: Random,
): { starter?: StarterRef; startedOver: boolean } {
  const { candidates, planned } = startersAround([slot.date]);
  const always = [...excluded, ...planned.map((entry) => entry.mealId)];
  const fresh = pickStarter(slot, candidates, new Set([...always, ...setAside]), today(), random);
  if (fresh) return { starter: { id: fresh.id, name: fresh.name }, startedOver: false };
  const again = setAside.length ? pickStarter(slot, candidates, new Set(always), today(), random) : undefined;
  return { starter: again && { id: again.id, name: again.name }, startedOver: !!again };
}

/** Suggestions with the household's starters added to the slots that need them most. */
export function withStarters(suggestions: Suggestion[], random?: Random): Suggestion[] {
  const assigned = assignStarters(
    suggestions.map((suggestion) => ({ slot: suggestion, mealIds: suggestion.meals.map((meal) => meal.id) })),
    random,
  );
  return suggestions.map((suggestion) => {
    const starter = assigned.get(slotKey(suggestion));
    return starter ? { ...suggestion, meals: [...suggestion.meals, starter] } : suggestion;
  });
}

/** Every starter that may be drawn (assistant ideas included), and those planned within a week of `dates`. */
function startersAround(dates: string[]): { candidates: (StarterCandidate & { name: string })[]; planned: { date: string; mealId: number }[] } {
  const sorted = [...dates].sort();
  const first = addDays(sorted[0]!, -(STARTER_WINDOW_DAYS - 1));
  const last = addDays(sorted[sorted.length - 1]!, STARTER_WINDOW_DAYS - 1);
  const planned = getDays(first, daysBetween(first, last) + 1).slots.flatMap((slot) =>
    slot.entries.filter((entry) => entry.mealKind === "entree").map((entry) => ({ date: slot.date, mealId: entry.mealId })),
  );
  const meals = [...listMeals({ kind: "entree" }), ...listMeals({ kind: "entree", status: "idea" })];
  const facts = factsOf(meals.map((meal) => meal.id));
  const candidates = meals.map((meal) => ({
    ...meal,
    durationMin: facts.get(meal.id)?.durationMin ?? null,
    fibre: facts.get(meal.id)?.nutrients?.fibre,
  }));
  return { candidates, planned };
}

/** Fibre and kcal of a main, its parts summed; undefined when one part is unknown. */
function mainNutrients(mealIds: number[], facts: ReturnType<typeof factsOf>): MainNutrients | undefined {
  const parts = mealIds.map((id) => facts.get(id)?.nutrients);
  if (!parts.length || parts.some((part) => !part)) return undefined;
  return {
    fibre: parts.reduce((sum, part) => sum + part!.fibre, 0),
    kcal: parts.reduce((sum, part) => sum + part!.kcal, 0),
  };
}
