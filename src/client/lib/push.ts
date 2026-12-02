import { api, unwrap } from "@/lib/api/api";

/** Push needs the service worker (installed by the production build) and the Push API (on iPhone: the app on the home screen). */
export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const registration = () => navigator.serviceWorker.getRegistration();

/** The server's VAPID public key (base64url) as the bytes `subscribe` wants. */
function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

async function send(sub: PushSubscription, player: string | null): Promise<void> {
  const { endpoint, keys } = sub.toJSON();
  await unwrap(
    api.push.subscription.$post({ json: { endpoint: endpoint!, keys: { p256dh: keys!.p256dh!, auth: keys!.auth! }, player } }),
  );
}

/** This device's subscription, when it has one and notifications are still allowed. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported() || Notification.permission !== "granted") return null;
  return (await (await registration())?.pushManager.getSubscription()) ?? null;
}

/** Subscribes this device; `player` is the member it plays as, so it is not told of its own moves in the draw game. */
export async function enablePush(player: string | null): Promise<boolean> {
  const reg = await registration();
  if (!reg) throw new Error("Notifications indisponibles ici : ouvrez l’app installée.");
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications refusées dans le navigateur.");
  const { key } = await unwrap(api.push.key.$get());
  await send(await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }), player);
  return true;
}

export async function disablePush(): Promise<boolean> {
  const sub = await (await registration())?.pushManager.getSubscription();
  if (sub) {
    await unwrap(api.push.unsubscribe.$post({ json: { endpoint: sub.endpoint } }));
    await sub.unsubscribe();
  }
  return false;
}

let linked: string | null | undefined;

/** Tells the server which member this subscribed device plays as (once per change): the draw news go to the others. */
export async function linkPushPlayer(player: string | null): Promise<void> {
  if (linked === player) return;
  const sub = await currentSubscription();
  if (!sub) return;
  linked = player;
  await send(sub, player).catch(() => {
    linked = undefined; // offline: tried again next time
  });
}
