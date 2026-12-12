/**
 * The starters a draw adds on its own, as plain calculations: which slots need one most,
 * how many a rolling week may hold, and which starter suits a slot.
 */
import type { Moment } from "@shared/constants";
import { addDays, isoWeekday } from "@shared/dates";
import { pick, type DrawCandidate, type Random } from "./draw";

/** A main with this much fibre per person needs no starter for its fibre. */
const RICH_FIBRE = 10;
/** A main under this many kcal per person is light: a starter rounds it out. */
const LIGHT_KCAL = 500;
const LIGHT_BONUS = 0.5;
/** A weekday lunch leaves little time: only starters this quick. */
const WEEKDAY_LUNCH_MAX_MINUTES = 15;
/** The quota counts starters over any run of this many days. */
export const STARTER_WINDOW_DAYS = 7;

/** Fibre and kcal per person of a slot's main, all its parts summed. */
export interface MainNutrients {
  fibre: number;
  kcal: number;
}

export interface StarterCandidate extends DrawCandidate {
  durationMin: number | null;
  /** fibre per person of its first recipe; undefined when unknown */
  fibre?: number;
}

/**
 * How much a main would gain from a starter: its lack of fibre, plus a bonus when it is light.
 *
 * Args:
 *   main: the main's nutrients per person; undefined when unknown.
 *
 * Returns:
 *   0 for an unknown main, up to 1.5 for a light main without fibre.
 */
export function starterNeed(main: MainNutrients | undefined): number {
  if (!main) return 0;
  const fibreGap = Math.max(0, 1 - main.fibre / RICH_FIBRE);
  return fibreGap + (main.kcal < LIGHT_KCAL ? LIGHT_BONUS : 0);
}

/**
 * Orders slots by how much their main needs a starter, most first; chance settles ties.
 *
 * Args:
 *   slots: the slots, each with its main's nutrients.
 *   random: the draw's random source.
 *
 * Returns:
 *   A new array, sorted.
 */
export function rankSlots<Slot extends { main?: MainNutrients }>(slots: Slot[], random: Random): Slot[] {
  const shuffled = [...slots];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other]!, shuffled[index]!];
  }
  return shuffled.sort((a, b) => starterNeed(b.main) - starterNeed(a.main));
}

/**
 * Whether a starter on `date` keeps every run of 7 days that contains it under the quota.
 *
 * Args:
 *   date: the day of the new starter.
 *   starterDates: the days that already hold a starter (one entry per starter).
 *   perWeek: the most starters any 7 days may hold.
 */
export function fitsQuota(date: string, starterDates: string[], perWeek: number): boolean {
  for (let offset = 0; offset < STARTER_WINDOW_DAYS; offset++) {
    const first = addDays(date, -offset);
    const last = addDays(first, STARTER_WINDOW_DAYS - 1);
    const inWindow = starterDates.filter((day) => day >= first && day <= last).length;
    if (inWindow + 1 > perWeek) return false;
  }
  return true;
}

/** Whether a starter that takes `durationMin` fits the slot: a weekday lunch only takes quick ones (unknown = too long). */
export function fitsSlot(slot: { date: string; moment: Moment }, durationMin: number | null): boolean {
  const weekdayLunch = slot.moment === "midi" && isoWeekday(slot.date) <= 5;
  if (!weekdayLunch) return true;
  return durationMin !== null && durationMin <= WEEKDAY_LUNCH_MAX_MINUTES;
}

/**
 * Draws a starter for a slot: the longer since it was eaten and the more fibre it has, the likelier.
 *
 * Args:
 *   slot: where it goes.
 *   candidates: every starter that may be drawn.
 *   excluded: ids that must not be drawn (planned nearby, already in this draw, set aside).
 *   today: today's date, for the weights.
 *   random: the draw's random source.
 *
 * Returns:
 *   The starter, or undefined when none fits.
 */
export function pickStarter<Candidate extends StarterCandidate>(
  slot: { date: string; moment: Moment },
  candidates: Candidate[],
  excluded: Set<number>,
  today: string,
  random: Random,
): Candidate | undefined {
  const pool = candidates.filter((candidate) => !excluded.has(candidate.id) && fitsSlot(slot, candidate.durationMin));
  return pick(pool, today, random, fibreBias);
}

/** Favours starters with vegetables: 1 without fibre (or unknown), up to 2 for a fibre-rich one. */
function fibreBias(candidate: StarterCandidate): number {
  return 1 + Math.min((candidate.fibre ?? 0) / RICH_FIBRE, 1);
}
