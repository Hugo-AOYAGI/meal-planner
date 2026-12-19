/** Minutes of work, of cooking and of rest (resting, chilling, freezing); null = none or unknown. */
export interface RecipeTimes {
  prepMin: number | null;
  cookMin: number | null;
  restMin: number | null;
}

/** Minutes from start to table, rest included; null when no time is known. */
export function totalMinutes({ prepMin, cookMin, restMin }: RecipeTimes): number | null {
  const known = [prepMin, cookMin, restMin].filter((minutes) => minutes !== null);
  return known.length ? known.reduce((total, minutes) => total + minutes, 0) : null;
}
