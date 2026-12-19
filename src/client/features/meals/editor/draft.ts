import type { Ingredient, Recipe, RecipeInput } from "@shared/schemas";
import { numberText, parseNumber } from "@/lib/formatting/format";

/** Form state of a recipe: numbers stay text until saved. */
export interface LineDraft {
  key: string;
  ingredient: Ingredient | null;
  quantity: string;
  unit: string;
  grams: string;
  gramsEstimated: boolean;
  note: string | null;
  /** "" = no element */
  section: string;
}

export interface RecipeDraft {
  id?: number;
  name: string;
  servings: string;
  prep: string;
  cook: string;
  rest: string;
  sourceUrl: string;
  /** one step per line; "# Caramel" is a title */
  steps: string;
  lines: LineDraft[];
}

let lineCount = 0;

export const blankLine = (section = ""): LineDraft => ({
  key: `line-${lineCount++}`,
  ingredient: null,
  quantity: "",
  unit: "",
  grams: "",
  gramsEstimated: false,
  note: null,
  section,
});

export function recipeToDraft(recipe: Recipe | null): RecipeDraft {
  if (!recipe) return { name: "", servings: "4", prep: "", cook: "", rest: "", sourceUrl: "", steps: "", lines: [blankLine()] };
  return {
    id: recipe.id,
    name: recipe.name,
    servings: String(recipe.servings),
    prep: numberText(recipe.prepMin),
    cook: numberText(recipe.cookMin),
    rest: numberText(recipe.restMin),
    sourceUrl: recipe.sourceUrl ?? "",
    steps: recipe.steps.join("\n"),
    lines: recipe.lines.map((l) => ({
      key: `line-${lineCount++}`,
      ingredient: l.ingredient,
      quantity: numberText(l.quantity),
      unit: l.unit,
      grams: numberText(l.grams),
      gramsEstimated: l.gramsEstimated,
      note: l.note,
      section: l.section ?? "",
    })),
  };
}

const parseMinutes = (text: string): number | null => {
  const minutes = parseNumber(text);
  return minutes === null ? null : Math.round(minutes);
};

export function draftToInput(draft: RecipeDraft): Omit<RecipeInput, "mealId"> {
  return {
    name: draft.name.trim(),
    servings: Math.round(parseNumber(draft.servings) ?? 4),
    prepMin: parseMinutes(draft.prep),
    cookMin: parseMinutes(draft.cook),
    restMin: parseMinutes(draft.rest),
    sourceUrl: draft.sourceUrl.trim() || null,
    steps: draft.steps.split("\n").map((s) => s.trim()).filter(Boolean),
    lines: draft.lines.flatMap((l) =>
      l.ingredient
        ? [
            {
              ingredientId: l.ingredient.id,
              quantity: parseNumber(l.quantity),
              unit: l.unit.trim(),
              grams: parseNumber(l.grams),
              gramsEstimated: l.gramsEstimated,
              note: l.note,
              section: l.section.trim() || null,
            },
          ]
        : [],
    ),
  };
}
