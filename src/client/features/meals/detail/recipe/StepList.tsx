import { scaleStep } from "@shared/calc/scale";
import { stepSections } from "@shared/calc/sections";
import type { Recipe } from "@shared/schemas";
import { formatQuantity } from "@/lib/formatting/format";

/** The steps under the title of their element, numbered from 1 in each, with their amounts for `servings` people. */
export function StepList({ recipe, servings }: { recipe: Recipe; servings: number }) {
  return (
    <section>
      <h3 className="display mt-3 mb-2.5 text-xl">Préparation</h3>
      <div className="flex flex-col gap-5">
        {stepSections(recipe.steps).map(({ title, items }, i) => (
          <div key={i}>
            {title !== null && <h4 className="mb-2 border-t-2 border-foreground pt-2 text-sm font-bold max-md:text-[15px]">{title}</h4>}
            <ol className="flex flex-col gap-3 text-sm leading-normal max-md:text-[15px]">
              {items.map((step, j) => (
                <li key={j} className="grid grid-cols-[1.75rem_1fr] items-baseline">
                  <span className="display text-xl tabular-nums">{j + 1}</span>
                  <span>
                    {scaleStep(step, recipe.servings, servings).map((part, k) =>
                      typeof part === "string" ? part : (
                        <strong key={k} className="tabular-nums">
                          {formatQuantity(part.quantity, part.unit)}
                        </strong>
                      ),
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
}
