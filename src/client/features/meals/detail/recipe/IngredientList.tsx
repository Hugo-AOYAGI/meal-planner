import { useState } from "react";
import { scale } from "@shared/calc/scale";
import { lineSections, mergeLines } from "@shared/calc/sections";
import type { Ingredient, Recipe, RecipeLine } from "@shared/schemas";
import { TextTabs } from "@/components/layout/TextTabs";
import { IngredientDialog } from "@/features/meals/ingredients/IngredientDialog";
import { formatGrams, formatQuantity, isWeightUnit } from "@/lib/formatting/format";

const STORAGE_KEY = "ingredients-view";
const VIEWS = [
  { value: "all", label: "Tout" },
  { value: "sections", label: "Par élément" },
] as const;
type View = (typeof VIEWS)[number]["value"];

/** Whether ingredients are shown summed or by element, remembered on this device. */
function useIngredientsView() {
  const [view, setView] = useState<View>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === "sections" ? "sections" : "all";
    } catch {
      return "all";
    }
  });
  const choose = (next: View) => {
    setView(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // private window: the choice lasts until the recipe is closed
    }
  };
  return [view, choose] as const;
}

interface LinesProps {
  lines: RecipeLine[];
  /** what the stored amounts are multiplied by, as base and shown number of people */
  base: number;
  servings: number;
  onOpen: (ingredient: Ingredient) => void;
}

function Lines({ lines, base, servings, onOpen }: LinesProps) {
  return (
    <ul className="text-sm max-md:text-[15px]">
      {lines.map((line) => {
        const grams = scale(line.grams, base, servings);
        return (
          <li key={line.id} className="grid grid-cols-[5.5rem_1fr_auto] items-baseline gap-3 border-t-2 border-foreground py-2">
            <span className="font-bold tabular-nums">{formatQuantity(scale(line.quantity, base, servings), line.unit)}</span>
            <span className="min-w-0">
              <button type="button" onClick={() => onOpen(line.ingredient)} className="text-left hover:underline">
                {line.ingredient.name}
              </button>
              {line.note && <span className="text-dim"> · {line.note}</span>}
            </span>
            {!!grams && !isWeightUnit(line.unit) && (
              <span className="text-xs whitespace-nowrap text-dim tabular-nums" title={line.gramsEstimated ? "Poids estimé" : undefined}>
                ≈ {formatGrams(grams)}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The ingredients for `servings` people. A recipe made of elements can show them summed or element by element. */
export function IngredientList({ recipe, servings }: { recipe: Recipe; servings: number }) {
  const [view, setView] = useIngredientsView();
  const [ingredient, setIngredient] = useState<Ingredient | null>(null);
  const hasSections = recipe.lines.some((line) => line.section !== null);
  const shown = { base: recipe.servings, servings, onOpen: setIngredient };

  return (
    <section>
      <div className="mt-3 mb-2 flex items-center justify-between gap-3">
        <h3 className="display text-xl">Ingrédients</h3>
        {hasSections && <TextTabs items={VIEWS} value={view} onChange={setView} className="-mb-2 max-md:mb-0" />}
      </div>
      {hasSections && view === "sections" ? (
        <div className="flex flex-col gap-4">
          {lineSections(recipe.lines).map(({ title, items }) => (
            <div key={title ?? ""}>
              <h4 className="mb-1.5 text-sm font-bold max-md:text-[15px]">{title ?? "Autres"}</h4>
              <Lines lines={items} {...shown} />
            </div>
          ))}
        </div>
      ) : (
        <Lines lines={hasSections ? mergeLines(recipe.lines) : recipe.lines} {...shown} />
      )}
      <IngredientDialog open={ingredient !== null} onOpenChange={(open) => !open && setIngredient(null)} ingredient={ingredient} />
    </section>
  );
}
