import { type Moment, MOMENTS, REMIND_HOURS } from "@shared/constants";
import { today } from "@shared/dates";
import type { Slot } from "@shared/schemas";
import { getDays } from "../planning/plan";
import { everyDayAt } from "./schedule";
import { sendPush } from "./send";

const TITLES: Record<Moment, string> = { midi: "Ce midi", soir: "Ce soir" };

/** The notification of a slot, or null when it asks for none (or has nothing planned). */
export function mealReminder(slot: Slot): { title: string; body: string } | null {
  if (!slot.remind || !slot.entries.length) return null;
  const meals = slot.entries.map((e) => (e.leftoverId ? `restes de ${e.mealName.toLowerCase()}` : e.mealName));
  return { title: TITLES[slot.moment], body: `${meals.join(" · ")} (${slot.servings} pers.)` };
}

/** Tells every subscribed device of today's `moment` meal, when it asks for it. */
export async function sendMealReminder(moment: Moment, date = today()): Promise<number> {
  const slot = getDays(date, 1).slots.find((s) => s.moment === moment)!;
  const notice = mealReminder(slot);
  if (!notice) return 0;
  // high urgency: a sleeping Android phone shows it on time; kept 3 hours for a phone out of network, then pointless
  return sendPush({ ...notice, url: "/#planning", tag: `meal-${moment}` }, { ttl: 3 * 3600, urgency: "high" });
}

export function scheduleMealReminders(): void {
  for (const moment of MOMENTS) everyDayAt(REMIND_HOURS[moment], () => sendMealReminder(moment), `${moment} reminder`);
}
