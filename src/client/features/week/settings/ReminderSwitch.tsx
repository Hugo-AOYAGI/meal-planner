import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/actions/switch";
import { Label } from "@/components/ui/inputs/label";
import { currentSubscription, disablePush, enablePush, pushSupported } from "@/lib/push";
import { useIdentity } from "../draw/game/use-identity";

/**
 * This device's notifications, each device opting in: the reminders of planned meals (the bell of a slot), the leftover reminder (one a day at 17:00 when a leftover
 * waits for 2 days or more) and the draw game news (a game started, a player who joined, made their picks, validated).
 */
export function ReminderSwitch() {
  const me = useIdentity().me?.id ?? null;
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (pushSupported()) void currentSubscription().then((sub) => setOn(Boolean(sub)));
  }, []);
  if (!pushSupported()) return null;

  const toggle = (next: boolean) => {
    setBusy(true);
    (next ? enablePush(me) : disablePush())
      .then(setOn)
      .catch((e: Error) => toast.error(e.message))
      .finally(() => setBusy(false));
  };
  return (
    <Label className="flex min-h-8 items-center justify-between gap-2 border-t border-border pt-3 text-xs font-normal max-md:min-h-11 max-md:text-sm">
      Notifications sur cet appareil (repas, restes, tirage)
      <Switch checked={on ?? false} disabled={on === null || busy} onCheckedChange={toggle} />
    </Label>
  );
}
