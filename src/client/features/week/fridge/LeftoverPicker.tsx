import { Package, TriangleAlert } from "lucide-react";
import type { Moment } from "@shared/constants";
import { daysBetween } from "@shared/dates";
import { cn } from "@/lib/formatting/utils";
import { WARN_AFTER_DAYS, portionsLabel } from "./FridgeList";
import { useEatLeftover, useFridgeOn } from "./use-fridge";

interface LeftoverPickerProps {
  date: string;
  moment: Moment;
  /** leftovers already eaten at this meal, left out */
  exclude?: number[];
  onPlanned: () => void;
}

/**
 * The leftovers that can be eaten at a meal: those cooked by its day, with portions left. One tap plans it there as
 * "Restes". Those added by hand under a free name have no meal to plan and are left out. Nothing shows when none fits.
 */
export function LeftoverPicker({ date, moment, exclude = [], onPlanned }: LeftoverPickerProps) {
  const eat = useEatLeftover();
  const leftovers = (useFridgeOn(date).data ?? []).filter((l) => l.mealId !== null && !exclude.includes(l.id));
  if (!leftovers.length) return null;
  return (
    <section aria-label="Restes au frigo" className="rounded-lg bg-subtle px-3 pt-2 pb-1">
      <h3 className="micro-label text-foreground">Restes au frigo</h3>
      <ul className="flex flex-col">
        {leftovers.map((l) => {
          // its age on the day it would be eaten
          const age = Math.max(0, daysBetween(l.createdOn, date));
          const old = age >= WARN_AFTER_DAYS;
          return (
          <li key={l.id}>
            <button
              type="button"
              disabled={eat.isPending}
              onClick={() => eat.mutate({ id: l.id, date, moment }, { onSuccess: onPlanned })}
              className={cn(
                "-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-2 rounded-md px-2 text-left outline-none md:min-h-9",
                "hover:bg-active focus-visible:bg-active disabled:opacity-50",
              )}
            >
              <Package className="size-4 shrink-0 text-dim" />
              <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{l.name}</span>
              <span className={cn("flex shrink-0 items-center gap-1 text-xs tabular-nums", old ? "font-bold text-brand-text" : "text-dim")}>
                {portionsLabel(l.remaining)} · {age === 0 ? "du jour" : `${age} j`}
                {old && <TriangleAlert className="size-3.5" aria-label="à finir vite" />}
              </span>
            </button>
          </li>
          );
        })}
      </ul>
    </section>
  );
}

