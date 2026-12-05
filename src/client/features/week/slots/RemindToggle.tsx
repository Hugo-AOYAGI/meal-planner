import { Bell, BellOff } from "lucide-react";
import { toast } from "sonner";
import { REMIND_HOURS } from "@shared/constants";
import { today } from "@shared/dates";
import type { Slot } from "@shared/schemas";
import { Button } from "@/components/ui/actions/button";
import { useSetSlot } from "@/lib/api/queries";
import { currentSubscription, enablePush, pushSupported } from "@/lib/push";
import { useIdentity } from "@/features/week/draw/game/use-identity";

/** Whether the reminder time of `slot` is still ahead. */
function ahead(slot: Slot): boolean {
  const day = today();
  return slot.date > day || (slot.date === day && new Date().getHours() < REMIND_HOURS[slot.moment]);
}

/**
 * The slot's reminder: a push to the household's subscribed devices on its day, at 11:00 for lunch, 18:00 for dinner.
 * Sent by the server, so it comes even when the phone cannot reach it; turning it on subscribes this device if needed.
 */
export function RemindToggle({ slot }: { slot: Slot }) {
  const setSlot = useSetSlot();
  const me = useIdentity().me?.id ?? null;
  if (!slot.remind && !ahead(slot)) return null;

  const toggle = async () => {
    const remind = !slot.remind;
    setSlot.mutate({ date: slot.date, moment: slot.moment, remind });
    if (!remind) return;
    if (!pushSupported()) {
      toast("Rappel enregistré, mais cet appareil ne reçoit pas les notifications.");
      return;
    }
    if (await currentSubscription()) return;
    await enablePush(me).catch((e: Error) => toast.error(`Rappel enregistré, sans notification ici : ${e.message}`));
  };
  const hour = `${REMIND_HOURS[slot.moment]} h`;
  return (
    <Button
      variant={slot.remind ? "secondary" : "ghost"}
      size="sm"
      className="ml-auto"
      aria-pressed={slot.remind}
      title={slot.remind ? `Notification à ${hour} : retirer` : `Me prévenir à ${hour}`}
      onClick={() => void toggle()}
    >
      {slot.remind ? <Bell /> : <BellOff className="text-dim" />}
      {hour}
    </Button>
  );
}
