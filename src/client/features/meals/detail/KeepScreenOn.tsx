import { Sun } from "lucide-react";
import { useEffect, useState } from "react";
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
      title={on ? "L'écran reste allumé" : "Garder l'écran allumé"}
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-sm border border-border px-1.5 text-[11px] font-bold outline-none focus-visible:bg-active max-md:h-8",
        on ? "bg-foreground text-background" : "bg-surface text-muted-foreground hover:bg-subtle",
      )}
    >
      <Sun className="size-3" />
      Écran allumé
    </button>
  );
}
