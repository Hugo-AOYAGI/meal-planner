import type { Leftover } from "@shared/schemas";
import { sendPush } from "../push/send";
import { listFridge } from "./leftovers";

/** A leftover this many days old or more is worth a reminder. */
export const REMIND_AFTER_DAYS = 2;
/** The reminder goes out once a day at this local hour. */
const REMIND_HOUR = 17;

const portions = (n: number) => `${n} part${n > 1 ? "s" : ""}`;

/** The reminder's text, or null when nothing in the fridge is old enough to remind of. */
export function reminderText(fridge: Leftover[]): string | null {
  const old = fridge.filter((l) => l.age >= REMIND_AFTER_DAYS);
  if (!old.length) return null;
  return `Au frigo : ${old.map((l) => `${l.name.toLowerCase()} (${portions(l.remaining)}, ${l.age} j)`).join(", ")}`;
}

/** Sends the reminder to every subscribed device. */
export async function sendReminder(): Promise<number> {
  const body = reminderText(listFridge());
  if (!body) return 0;
  // normal urgency: Android may hold it until the phone wakes, which is fine for a reminder
  return sendPush({ title: "Restes", body, url: "/#planning", tag: "leftovers" }, { ttl: 6 * 3600 });
}

/** Sends the leftover reminder every day at 17:00 (local time), in-process. */
export function scheduleReminders(): void {
  const next = new Date();
  next.setHours(REMIND_HOUR, 0, 0, 0);
  if (next.getTime() <= Date.now()) next.setDate(next.getDate() + 1);
  setTimeout(() => {
    sendReminder()
      .catch((e) => console.error("reminder failed", e))
      .finally(scheduleReminders);
  }, next.getTime() - Date.now()).unref();
}
