/** Scaled value = stored value x requested servings / base servings. Nothing is re-estimated. */
export function scaleFactor(baseServings: number, servings: number): number {
  return baseServings > 0 ? servings / baseServings : 1;
}

export function scale(value: number | null, baseServings: number, servings: number): number | null {
  return value === null ? null : value * scaleFactor(baseServings, servings);
}

export type StepPart = string | { quantity: number; unit: string };

const STEP_QUANTITY = /\{\s*(\d+(?:[.,]\d+)?)\s*([^{}]*?)\s*\}/g;

/**
 * Splits a recipe step into text and scaled quantities. A quantity that depends on the number of
 * people is written in braces, with an optional unit: "Former {4} steaks", "ajouter {150 g} de farine".
 * Numbers outside braces (temperatures, times) are left as they are.
 */
export function scaleStep(step: string, baseServings: number, servings: number): StepPart[] {
  const factor = scaleFactor(baseServings, servings);
  const parts: StepPart[] = [];
  let last = 0;
  for (const match of step.matchAll(STEP_QUANTITY)) {
    if (match.index > last) parts.push(step.slice(last, match.index));
    parts.push({ quantity: Number(match[1]!.replace(",", ".")) * factor, unit: match[2]! });
    last = match.index + match[0].length;
  }
  if (last < step.length) parts.push(step.slice(last));
  return parts;
}
