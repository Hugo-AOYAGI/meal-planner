import { eq } from "drizzle-orm";
import webpush from "web-push";
import type { PushSubscriptionInput } from "@shared/schemas";
import { db } from "../../db";
import { pushSubscription, setting } from "../../db/schema";

const VAPID_KEY = "vapid";
/** Who to contact about the pushes, sent to the push services; override it with an address of yours. */
const SUBJECT = process.env.MEAL_PLANNER_PUSH_SUBJECT ?? "mailto:meal-planner@example.com";

/** The server's VAPID keys, made on first use and kept in the database. */
function vapid(): { publicKey: string; privateKey: string } {
  const row = db.select().from(setting).where(eq(setting.key, VAPID_KEY)).get();
  if (row) return row.value as { publicKey: string; privateKey: string };
  const keys = webpush.generateVAPIDKeys();
  db.insert(setting).values({ key: VAPID_KEY, value: keys }).onConflictDoNothing().run();
  return keys;
}

export const pushPublicKey = () => vapid().publicKey;

/** Records a device, or updates it: `player` is the member it plays as in the draw game (null: not said yet). */
export function subscribe({ endpoint, keys, player = null }: PushSubscriptionInput): void {
  db.insert(pushSubscription)
    .values({ endpoint, p256dh: keys.p256dh, auth: keys.auth, player })
    .onConflictDoUpdate({ target: pushSubscription.endpoint, set: { p256dh: keys.p256dh, auth: keys.auth, player } })
    .run();
}

export function unsubscribe(endpoint: string): void {
  db.delete(pushSubscription).where(eq(pushSubscription.endpoint, endpoint)).run();
}

/** What the service worker shows (see public/sw.js). */
export interface PushPayload {
  title: string;
  body: string;
  url: string;
  /** a new notification with the same tag replaces the last one */
  tag: string;
  /** not shown on a device where the app is in front: it already shows the news */
  skipIfVisible?: boolean;
}

export interface PushOptions {
  /** seconds the push service keeps it for a device that is offline */
  ttl: number;
  /** high: delivered at once, even to a sleeping Android phone */
  urgency?: "normal" | "high";
}

/** Sends to each subscribed device `to` accepts (by the member it plays as); devices the push service forgot are dropped. */
export async function sendPush(
  payload: PushPayload,
  { ttl, urgency = "normal" }: PushOptions,
  to: (player: string | null) => boolean = () => true,
): Promise<number> {
  const { publicKey, privateKey } = vapid();
  const body = JSON.stringify(payload);
  let sent = 0;
  for (const s of db.select().from(pushSubscription).all()) {
    if (!to(s.player)) continue;
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, {
        vapidDetails: { subject: SUBJECT, publicKey, privateKey },
        TTL: ttl,
        urgency,
      });
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) unsubscribe(s.endpoint);
      else console.error("push failed", status ?? e);
    }
  }
  return sent;
}
