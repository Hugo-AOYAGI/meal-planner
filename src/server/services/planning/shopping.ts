import { and, asc, eq, inArray, isNull, lt } from "drizzle-orm";
import { AISLES, type Aisle } from "@shared/constants";
import { normalize } from "@shared/text";
import { daysFrom, today } from "@shared/dates";
import type { ShoppingCheckInput, ShoppingExcludeInput, ShoppingExtra, ShoppingExtraInput, ShoppingExtraUpdate, ShoppingList } from "@shared/schemas";
import { db } from "../../db";
import { ingredient, meal, planEntry, planSlot, shoppingBought, shoppingExtra } from "../../db/schema";
import { boughtKey, listAisles, type ShoppingSourceLine } from "@shared/calc/shopping";
import { notFound } from "../support/errors";
import { getRecipes } from "../catalog/recipes";

/** The planned meals of `days` days from today, the recipe lines of all of them (`sources`) and of those counted in the list (`lines`). */
function planned(days: number) {
  const dates = daysFrom(today(), days);
  const entries = db
    .select({ entryId: planEntry.id, excluded: planEntry.excluded, recipeId: planEntry.recipeId, servings: planSlot.servings, keep: planEntry.keep, date: planSlot.date, moment: planSlot.moment, mealId: meal.id, mealName: meal.name })
    .from(planEntry)
    .innerJoin(planSlot, eq(planSlot.id, planEntry.slotId))
    .innerJoin(meal, eq(meal.id, planEntry.mealId))
    .where(and(inArray(planSlot.date, dates), isNull(planEntry.leftoverId))) // leftovers eaten are not bought
    .orderBy(asc(planSlot.date), asc(planSlot.moment), asc(planEntry.position))
    .all();
  const recipes = new Map(getRecipes([...new Set(entries.flatMap((e) => (e.recipeId ? [e.recipeId] : [])))]).map((r) => [r.id, r]));

  const sources: ShoppingSourceLine[] = entries.flatMap((e) => {
    const r = e.recipeId ? recipes.get(e.recipeId) : undefined;
    return (r?.lines ?? []).map((l) => ({
      entryId: e.entryId,
      ingredientId: l.ingredient.id,
      ingredientName: l.ingredient.name,
      aisle: l.ingredient.aisle,
      quantity: l.quantity,
      unit: l.unit,
      grams: l.grams,
      baseServings: r!.servings,
      slotServings: e.servings + e.keep, // portions kept for later are cooked, so bought, too
      mealId: e.mealId,
      mealName: e.mealName,
      date: e.date,
      moment: e.moment,
    }));
  });
  const counted = new Set(entries.filter((e) => !e.excluded).map((e) => e.entryId));
  return { dates, entries, recipes, sources, lines: sources.filter((l) => counted.has(l.entryId)) };
}

/** What to buy for the meals planned over `days` days starting today, plus the lines added by hand. */
export function getShoppingList(days: number): ShoppingList {
  const { dates, entries, recipes, sources } = planned(days);
  const keys = new Set(sources.map(boughtKey));
  const bought = db.select().from(shoppingBought).all().map(boughtKey).filter((k) => keys.has(k));
  const meals = entries.map((e) => ({
    entryId: e.entryId,
    mealId: e.mealId,
    name: e.mealName,
    date: e.date,
    moment: e.moment,
    excluded: e.excluded,
    empty: !(e.recipeId && recipes.get(e.recipeId)?.lines.length),
  }));
  return { from: dates[0]!, to: dates.at(-1)!, aisles: listAisles({ sources, meals, bought }), extras: listShoppingExtras(), meals, sources, bought };
}

/**
 * Ticking in the list of `days` days means "bought for the meals counted in it now": a meal planned or put in the list
 * later comes back to buy. Unticking forgets the ingredient for every meal.
 */
export function setShoppingCheck({ days, ingredientId, checked }: ShoppingCheckInput): ShoppingList {
  db.delete(shoppingBought).where(lt(shoppingBought.date, today())).run(); // ticks of past days are obsolete
  if (checked) {
    const covered = planned(days).lines.filter((l) => l.ingredientId === ingredientId);
    if (covered.length)
      db.insert(shoppingBought)
        .values(covered.map(({ date, moment, mealId }) => ({ ingredientId, date, moment, mealId })))
        .onConflictDoNothing()
        .run();
  } else db.delete(shoppingBought).where(eq(shoppingBought.ingredientId, ingredientId)).run();
  return getShoppingList(days);
}

/** Leaves a planned meal out of the list (or puts it back); a slot rewrite keeps the choice, see `applySlot`. */
export function setShoppingExclusion({ days, entryId, excluded }: ShoppingExcludeInput): ShoppingList {
  if (!db.update(planEntry).set({ excluded }).where(eq(planEntry.id, entryId)).returning().get()) throw notFound("Repas planifié", entryId);
  return getShoppingList(days);
}

/** The hand-added lines; those ticked before today are gone (bought on an earlier trip). */
function listShoppingExtras(): ShoppingExtra[] {
  db.delete(shoppingExtra).where(and(eq(shoppingExtra.checked, true), lt(shoppingExtra.checkedOn, today()))).run();
  return db
    .select({ id: shoppingExtra.id, label: shoppingExtra.label, checked: shoppingExtra.checked, aisle: shoppingExtra.aisle })
    .from(shoppingExtra)
    .orderBy(asc(shoppingExtra.id))
    .all();
}

/** "Citrons" → "citron": a label compared with ingredient names, accents, case and plural aside. */
const stem = (s: string) => normalize(s).replace(/(?<=\w{3})[sx]$/, "");

/** The aisle of the ingredient called like `label`, if the library has one. */
export function guessAisle(label: string): Aisle | null {
  const key = stem(label);
  const rows = db.select({ name: ingredient.name, aisle: ingredient.aisle }).from(ingredient).all();
  return rows.find((r) => stem(r.name) === key)?.aisle ?? null;
}

/** A hand-added line goes in its aisle: given, or that of the ingredient with its name; otherwise `classifyExtras` sorts it. */
export function addShoppingExtra({ label, aisle }: ShoppingExtraInput): ShoppingExtra[] {
  db.insert(shoppingExtra).values({ label, aisle: aisle ?? guessAisle(label) }).run();
  return listShoppingExtras();
}

/** Hand-added lines not sorted into an aisle yet. */
export const unsortedExtras = () => db.select({ id: shoppingExtra.id, label: shoppingExtra.label }).from(shoppingExtra).where(isNull(shoppingExtra.aisle)).all();

/** Files lines in their aisle (an unknown aisle becomes "autre"); lines removed meanwhile are skipped. */
export function sortExtras(aisles: Record<number, string>): void {
  for (const [id, aisle] of Object.entries(aisles)) {
    const valid = (AISLES as readonly string[]).includes(aisle) ? (aisle as Aisle) : "autre";
    db.update(shoppingExtra).set({ aisle: valid }).where(eq(shoppingExtra.id, Number(id))).run();
  }
}

export function updateShoppingExtra(id: number, patch: ShoppingExtraUpdate): ShoppingExtra[] {
  if (!db.select().from(shoppingExtra).where(eq(shoppingExtra.id, id)).get()) throw notFound("Ligne", id);
  const checkedOn = patch.checked === undefined ? {} : { checkedOn: patch.checked ? today() : null };
  if (Object.keys(patch).length) db.update(shoppingExtra).set({ ...patch, ...checkedOn }).where(eq(shoppingExtra.id, id)).run();
  return listShoppingExtras();
}

export function deleteShoppingExtra(id: number): ShoppingExtra[] {
  if (!db.delete(shoppingExtra).where(eq(shoppingExtra.id, id)).returning().get()) throw notFound("Ligne", id);
  return listShoppingExtras();
}
