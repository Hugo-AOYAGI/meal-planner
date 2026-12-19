import type { RecipeLine } from "@shared/schemas";

/** A part of a recipe ("Caramel", "Biscuit"); `title` is null for what comes before any title or belongs to no element. */
export interface Section<T> {
  title: string | null;
  items: T[];
}

/** The element a step opens when it is a title ("# Caramel"), null for an ordinary step. */
export function stepTitle(step: string): string | null {
  return step.match(/^#+\s*([^#\s].*)$/)?.[1]?.trim() ?? null;
}

/** Splits the steps at their titles. A recipe without titles is one untitled section. */
export function stepSections(steps: string[]): Section<string>[] {
  const sections: Section<string>[] = [];
  for (const step of steps) {
    const title = stepTitle(step);
    if (title !== null) sections.push({ title, items: [] });
    else if (sections.length) sections.at(-1)!.items.push(step);
    else sections.push({ title: null, items: [step] });
  }
  return sections;
}

/** The lines by element, in order of first appearance; those of no element come last. */
export function lineSections(lines: RecipeLine[]): Section<RecipeLine>[] {
  const byTitle = new Map<string | null, RecipeLine[]>();
  for (const line of lines) byTitle.set(line.section, [...(byTitle.get(line.section) ?? []), line]);
  return [...byTitle]
    .map(([title, items]) => ({ title, items }))
    .sort((a, b) => Number(a.title === null) - Number(b.title === null));
}

const sum = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : a + b);

/** One line per ingredient and unit, whatever the elements: the amounts are added up. An unquantified line joins a quantified one. */
export function mergeLines(lines: RecipeLine[]): RecipeLine[] {
  const merged: RecipeLine[] = [];
  for (const line of lines) {
    const index = merged.findIndex(
      (m) => m.ingredient.id === line.ingredient.id && (m.unit === line.unit || m.quantity === null || line.quantity === null),
    );
    const same = merged[index];
    if (!same) {
      merged.push(line);
      continue;
    }
    merged[index] = {
      ...same,
      unit: same.quantity === null ? line.unit : same.unit,
      quantity: sum(same.quantity, line.quantity),
      // one unknown weight makes the total unknown
      grams: same.grams === null || line.grams === null ? null : same.grams + line.grams,
      gramsEstimated: same.gramsEstimated || line.gramsEstimated,
      // a note speaks of one element's share, not of the total
      note: null,
    };
  }
  return merged;
}
