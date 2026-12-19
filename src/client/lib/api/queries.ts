import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { MealDetail, MealListQuery, MoveSlotInput, PreferenceInput, SetSlotInput, SettingsUpdate, Slot } from "@shared/schemas";
import { api, unwrap } from "@/lib/api/api";
import { invalidate, keys } from "@/lib/api/query";

export const useMeals = (filter: MealListQuery = {}) =>
  useQuery({
    queryKey: keys.meals.list(filter),
    queryFn: () => unwrap(api.meals.$get({ query: filter })),
    placeholderData: keepPreviousData,
  });

/** `silent`: no error toast and no retry, for places where the meal may have been deleted since. */
export const useMeal = (id: number, { silent = false } = {}) =>
  useQuery({
    queryKey: keys.meals.detail(id),
    queryFn: () => unwrap(api.meals[":id"].$get({ param: { id: String(id) } })),
    ...(silent && { meta: { silent }, retry: false }),
  });

/** Remembers how many people a recipe of the meal is shown for. Shown at once; quick taps are sent in order. */
export function useSetShownServings(mealId: number) {
  const qc = useQueryClient();
  const queryKey = keys.meals.detail(mealId);
  const mutationKey = ["shown-servings", mealId];
  return useMutation({
    mutationKey,
    scope: { id: mutationKey.join("-") },
    mutationFn: ({ recipeId, servings }: { recipeId: number; servings: number }) =>
      unwrap(api.recipes[":id"]["shown-servings"].$put({ param: { id: String(recipeId) }, json: { servings } })),
    onMutate: async ({ recipeId, servings }) => {
      qc.setQueryData<MealDetail>(
        queryKey,
        (meal) => meal && { ...meal, recipes: meal.recipes.map((r) => (r.id === recipeId ? { ...r, shownServings: servings } : r)) },
      );
      // a load already on its way would bring the old number back
      await qc.cancelQueries({ queryKey }, { revert: false });
    },
    // only after the last tap: an earlier refresh would step back
    onSettled: () => (qc.isMutating({ mutationKey }) === 1 ? qc.invalidateQueries({ queryKey }) : undefined),
  });
}

/** `days` consecutive days of the plan from `from`. */
export const usePlanDays = (from: string, days: number) =>
  useQuery({
    queryKey: keys.plan.days(from, days),
    queryFn: () => unwrap(api.plan.days.$get({ query: { from, days: String(days) } })),
    placeholderData: keepPreviousData,
  });

export const useSettings = () => useQuery({ queryKey: keys.settings, queryFn: () => unwrap(api.settings.$get()) });

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (json: SettingsUpdate) => unwrap(api.settings.$patch({ json })),
    onSuccess: () => invalidate.settings(qc),
  });
}

export const usePreferences = () => useQuery({ queryKey: keys.preferences, queryFn: () => unwrap(api.preferences.$get()) });

export function useAddPreference() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (json: PreferenceInput) => unwrap(api.preferences.$post({ json })),
    onSuccess: () => invalidate.preferences(qc),
  });
}

export function useRemovePreference() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => unwrap(api.preferences[":id"].$delete({ param: { id: String(id) } })),
    onSuccess: () => invalidate.preferences(qc),
  });
}

/** Sets a slot; plan mutations run one at a time so rapid edits land in order. */
export function useSetSlot() {
  const qc = useQueryClient();
  return useMutation({
    scope: { id: "plan" },
    mutationFn: (json: SetSlotInput) => unwrap(api.plan.slot.$put({ json })),
    onSuccess: () => invalidate.plan(qc),
  });
}

type SlotRef = MoveSlotInput["from"];
const isAt = (slot: Slot, at: SlotRef) => slot.date === at.date && slot.moment === at.moment;
type Pages = { pages: { slots: Slot[] }[] };

/** Swaps two slots in a cached plan (a week, a run of days or the planning's pages), when both are in it. */
function swapCached<T>(data: T, { from, to }: MoveSlotInput): T {
  if (!data || typeof data !== "object") return data;
  const paged = "pages" in data;
  const pages = paged ? (data as Pages).pages : [data as unknown as { slots: Slot[] }];
  const all = pages.flatMap((p) => p.slots ?? []);
  const source = all.find((s) => isAt(s, from));
  const target = all.find((s) => isAt(s, to));
  if (!source || !target) return data;
  const swap = (s: Slot): Slot =>
    isAt(s, from) ? { ...target, date: s.date, moment: s.moment } : isAt(s, to) ? { ...source, date: s.date, moment: s.moment } : s;
  const swapped = pages.map((p) => ({ ...p, slots: p.slots.map(swap) }));
  return (paged ? { ...data, pages: swapped } : swapped[0]) as T;
}

/** Moves a slot's meals to another slot, swapping with what is there. The planning shows it at once. */
export function useMoveSlot() {
  const qc = useQueryClient();
  return useMutation({
    scope: { id: "plan" },
    mutationFn: (json: MoveSlotInput) => unwrap(api.plan.move.$post({ json })),
    // at once, without waiting: the carried meal lands before the planning's extra slots close (see useSlotMove)
    onMutate: (move) => {
      void qc.cancelQueries({ queryKey: keys.plan.all }, { revert: false });
      qc.setQueriesData({ queryKey: keys.plan.all }, (data: unknown) => swapCached(data, move));
    },
    onSettled: () => invalidate.plan(qc),
  });
}
