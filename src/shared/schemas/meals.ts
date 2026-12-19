import { z } from "zod";
import { ASSISTANTS, LEFTOVER_ENDS } from "../constants";
import {
  dateSchema, idSchema, ingredientSchema, mealKindSchema, mealStatusSchema,
  momentSchema, nutritionSchema, patchOf, queryInt,
} from "./common";

// ---------- recipes ----------
export const recipeLineInputSchema = z.object({
  ingredientId: idSchema,
  /** null = "to taste", no quantity */
  quantity: z.number().nonnegative().nullable().default(null),
  /** free text: g, ml, gousses, ... ; "" for pieces */
  unit: z.string().trim().max(30).default(""),
  /** weight in grams for the stored quantity; null = unknown (line skipped in nutrition) */
  grams: z.number().nonnegative().nullable().default(null),
  gramsEstimated: z.boolean().default(false),
  note: z.string().trim().max(200).nullable().default(null),
  /** the element of the recipe it goes in ("Caramel"); an ingredient used in two elements has a line in each */
  section: z.string().trim().max(60).nullable().default(null),
});
export type RecipeLineInput = z.infer<typeof recipeLineInputSchema>;

export const recipeLineSchema = z.object({
  id: idSchema,
  position: z.number().int(),
  ingredient: ingredientSchema,
  quantity: z.number().nullable(),
  unit: z.string(),
  grams: z.number().nullable(),
  gramsEstimated: z.boolean(),
  note: z.string().nullable(),
  section: z.string().nullable(),
});
export type RecipeLine = z.infer<typeof recipeLineSchema>;

const minutesSchema = z.number().int().nonnegative().nullable().default(null);

export const recipeInputSchema = z.object({
  mealId: idSchema,
  name: z.string().trim().min(1).max(120),
  servings: z.number().int().positive().max(50).default(4),
  /** minutes of work, of cooking, and of rest (resting, chilling, freezing); the total is computed from them */
  prepMin: minutesSchema,
  cookMin: minutesSchema,
  restMin: minutesSchema,
  /** one action each; a step "# Caramel" is the title of the steps after it */
  steps: z.array(z.string().trim().min(1)).default([]),
  sourceUrl: z.string().url().nullable().default(null),
  lines: z.array(recipeLineInputSchema).default([]),
});
export type RecipeInput = z.infer<typeof recipeInputSchema>;

/** Partial update; when `lines` is present it replaces all lines. */
export const recipeUpdateSchema = patchOf(recipeInputSchema.omit({ mealId: true }));
export type RecipeUpdate = z.infer<typeof recipeUpdateSchema>;

export const recipeSchema = z.object({
  id: idSchema,
  mealId: idSchema,
  name: z.string(),
  /** servings the quantities refer to: the recipe base servings, or the requested ones when fetched with ?servings=N */
  servings: z.number().int(),
  /** how many people to show it for, as last picked on its page; null = never picked. Independent of the plan */
  shownServings: z.number().int().nullable(),
  prepMin: z.number().int().nullable(),
  cookMin: z.number().int().nullable(),
  restMin: z.number().int().nullable(),
  /** minutes from start to table, rest included */
  durationMin: z.number().int().nullable(),
  steps: z.array(z.string()),
  sourceUrl: z.string().nullable(),
  position: z.number().int(),
  lines: z.array(recipeLineSchema),
  nutrition: nutritionSchema,
});
export type Recipe = z.infer<typeof recipeSchema>;

export const shownServingsSchema = z.object({ servings: z.number().int().positive().max(50) });

export const recipeQuerySchema = z.object({
  /** scale quantities and grams to this number of people (nutrition per person is unaffected) */
  servings: queryInt.max(50).optional(),
});

// ---------- meals ----------
export const mealInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  kind: mealKindSchema.default("plat"),
  status: mealStatusSchema.default("regular"),
  notes: z.string().trim().max(2000).nullable().default(null),
});
export type MealInput = z.infer<typeof mealInputSchema>;
export const mealUpdateSchema = patchOf(mealInputSchema);
export type MealUpdate = z.infer<typeof mealUpdateSchema>;

export const mealSummarySchema = z.object({
  id: idSchema,
  name: z.string(),
  kind: mealKindSchema,
  status: mealStatusSchema,
  notes: z.string().nullable(),
  /** most recent plan entry dated today or earlier; null = never cooked */
  lastCooked: dateSchema.nullable(),
  timesCooked: z.number().int(),
  recipeCount: z.number().int(),
});
export type MealSummary = z.infer<typeof mealSummarySchema>;

export const mealDetailSchema = mealSummarySchema.extend({ recipes: z.array(recipeSchema) });
export type MealDetail = z.infer<typeof mealDetailSchema>;

export const mealListQuerySchema = z.object({
  /** words that must each appear in the meal's name or in one of its ingredients */
  q: z.string().optional(),
  /** ingredients the meal must not contain (separated by commas or spaces) */
  excludes: z.string().optional(),
  kind: mealKindSchema.optional(),
  status: mealStatusSchema.optional(),
});
export type MealListQuery = z.infer<typeof mealListQuerySchema>;

// ---------- settings ----------
/** A household member, as the draw game knows them. `id` is stable; name and colour can change. */
export const memberSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(30),
  /** one of the palette tokens (sun, tomato, leaf, sky, lilac, rose) */
  color: z.enum(["sun", "tomato", "leaf", "sky", "lilac", "rose"]),
});
export type Member = z.infer<typeof memberSchema>;

export const settingsSchema = z.object({
  /** default servings for newly created slots */
  householdSize: z.number().int().positive().max(50),
  /** moments the draw fills */
  drawMoments: z.array(momentSchema),
  /** the agent behind the chat */
  assistant: z.enum(ASSISTANTS),
  /** the people who play the draw; each device says which one it is */
  members: z.array(memberSchema).max(6),
  /** the quick draw only offers meals ready in this many minutes */
  quickMaxMinutes: z.number().int().min(5).max(120),
  /** the draw adds at most this many starters over any 7 days; 0 = none */
  startersPerWeek: z.number().int().min(0).max(7),
});
export type Settings = z.infer<typeof settingsSchema>;
export const settingsUpdateSchema = patchOf(settingsSchema);
export type SettingsUpdate = z.infer<typeof settingsUpdateSchema>;
export const DEFAULT_SETTINGS: Settings = { householdSize: 2, drawMoments: ["soir"], assistant: "claude", members: [], quickMaxMinutes: 25, startersPerWeek: 2 };


// ---------- household preferences ----------
export const preferenceInputSchema = z.object({ text: z.string().trim().min(1).max(300) });
export type PreferenceInput = z.infer<typeof preferenceInputSchema>;
export const preferenceSchema = preferenceInputSchema.extend({ id: idSchema });
export type Preference = z.infer<typeof preferenceSchema>;

// ---------- fridge ----------
/** A leftover in the fridge: portions kept from a planned meal, or added by hand. */
export const leftoverSchema = z.object({
  id: idSchema,
  /** the meal it comes from; null for one added by hand under a free name */
  mealId: idSchema.nullable(),
  name: z.string(),
  /** the day it was cooked */
  createdOn: dateSchema,
  /** days since `createdOn` */
  age: z.number().int(),
  /** portions left */
  remaining: z.number().int(),
  /** added by hand rather than kept from a planned meal */
  manual: z.boolean(),
});
export type Leftover = z.infer<typeof leftoverSchema>;

/** A leftover added by hand: a meal of the library or a free name. */
export const leftoverInputSchema = z
  .object({
    mealId: idSchema.optional(),
    name: z.string().trim().min(1).max(120).optional(),
    portions: z.number().int().min(1).max(30),
    createdOn: dateSchema.optional(),
  })
  .refine((v) => v.mealId !== undefined || v.name !== undefined, "mealId ou name requis");
export type LeftoverInput = z.infer<typeof leftoverInputSchema>;

/** Corrects what is left (`remaining`), or takes it out of the fridge (`done`). */
export const leftoverUpdateSchema = z.object({
  remaining: z.number().int().min(0).max(30).optional(),
  done: z.enum(LEFTOVER_ENDS).optional(),
});
export type LeftoverUpdate = z.infer<typeof leftoverUpdateSchema>;

/** Eats a leftover at a meal: added to that slot as a "Restes" entry. */
export const leftoverEatSchema = z.object({ date: dateSchema, moment: momentSchema });
export type LeftoverEat = z.infer<typeof leftoverEatSchema>;

/** The fridge as it will be on `on` (default today): what is cooked by then and not finished. */
export const fridgeQuerySchema = z.object({ on: dateSchema.optional() });

/** A browser's Web Push subscription (`PushSubscription.toJSON()`). */
export const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
  /** the member this device plays as in the draw game */
  player: z.string().min(1).max(40).nullable().optional(),
});
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;
