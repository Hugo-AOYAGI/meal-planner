import { ExternalLink } from "lucide-react";
import type { Recipe } from "@shared/schemas";
import { ServingsStepper } from "@/components/controls/ServingsStepper";
import { formatDuration } from "@/lib/formatting/format";
import { KeepScreenOn } from "@/features/meals/detail/KeepScreenOn";
import { NutritionStrip } from "@/features/meals/detail/NutritionStrip";
import { IngredientList } from "@/features/meals/detail/recipe/IngredientList";
import { StepList } from "@/features/meals/detail/recipe/StepList";
import { TimeSplit } from "@/features/meals/detail/recipe/TimeSplit";

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

interface RecipeViewProps {
  recipe: Recipe;
  servings: number;
  onServingsChange: (servings: number) => void;
}

/** A recipe with its quantities scaled to `servings` people. */
export function RecipeView({ recipe, servings, onServingsChange }: RecipeViewProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <ServingsStepper value={servings} onChange={onServingsChange} />
        <span className="text-sm font-bold">personnes</span>
        <span className="flex-1" />
        {recipe.durationMin !== null && (
          <span className="text-sm font-bold text-dim">{formatDuration(recipe.durationMin)}</span>
        )}
        <KeepScreenOn />
      </div>
      <TimeSplit times={recipe} />
      <NutritionStrip nutrition={recipe.nutrition} />
      {recipe.lines.length > 0 && <IngredientList recipe={recipe} servings={servings} />}
      {recipe.steps.length > 0 && <StepList recipe={recipe} servings={servings} />}
      {recipe.sourceUrl && (
        <a
          href={recipe.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 self-start text-[11px] text-dim hover:text-foreground"
        >
          <ExternalLink className="size-3" />
          {host(recipe.sourceUrl)}
        </a>
      )}
    </div>
  );
}
