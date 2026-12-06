import { Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/formatting/utils";

const STORAGE_KEY = "keep-screen-on";
const supported = typeof navigator !== "undefined" && "wakeLock" in navigator;

const remembered = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
};

/**
 * Keeps the screen awake while a recipe is open, for cooking with the phone on the counter. The choice is remembered:
 * once on, every recipe opens with it on. The browser drops the lock when the page is hidden, so it is taken again
 * when the page comes back. Nothing shows on browsers without the Screen Wake Lock API.
 */
export function KeepScreenOn() {
  const [on, setOn] = useState(remembered);

  useEffect(() => {
    if (!supported || !on) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (cancelled) void next.release();
        else lock = next;
      } catch {
        // refused (battery saver, permissions policy): the screen just sleeps as usual
      }
    };
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
    };
  }, [on]);

  if (!supported) return null;

  const toggle = () => {
    setOn(!on);
    toast(on ? "L'écran peut à nouveau s'éteindre" : "L'écran restera allumé", { id: STORAGE_KEY, duration: 1500 });
    try {
      localStorage.setItem(STORAGE_KEY, on ? "0" : "1");
    } catch {
      // private mode: the choice lasts for this recipe only
    }
  };

  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={toggle}
      aria-label="Garder l'écran allumé"
      title={on ? "L'écran reste allumé" : "Garder l'écran allumé"}
      className={cn(
        "inline-flex size-7 items-center justify-center rounded-sm border border-border outline-none focus-visible:bg-active max-md:size-11",
        on ? "bg-foreground text-background" : "bg-surface text-muted-foreground hover:bg-subtle",
      )}
    >
      <Sun className="size-3.5" />
    </button>
  );
}
