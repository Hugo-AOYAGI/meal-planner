import { useState } from "react";
import { toast } from "sonner";
import { MOMENTS, MOMENT_LABELS } from "@shared/constants";
import { addDays, daysFrom, today } from "@shared/dates";
import { WeekNav } from "@/components/layout/WeekNav";
import { dayParts } from "@/lib/formatting/format";
import { usePlanDays, useSetSlot } from "@/lib/api/queries";

interface PlanPickerProps {
  mealId: number;
  recipeId: number | null;
  onDone: () => void;
}

/** "Aujourd'hui", "Demain", or the short day name and number. */
function dayLabel(date: string, now: string): string {
  if (date === now) return "Aujourd’hui";
  if (date === addDays(now, 1)) return "Demain";
  const { name, day } = dayParts(date);
  return `${name} ${day}`;
}

/** Pick a day and moment to add the meal to: the next 7 days first, then any other 7 days. */
export function PlanPicker({ mealId, recipeId, onDone }: PlanPickerProps) {
  const now = today();
  const [from, setFrom] = useState(now);
  const plan = usePlanDays(from, 7);
  const setSlot = useSetSlot();

  return (
    <div className="flex flex-col gap-2">
      <WeekNav from={from} onShift={(n) => setFrom((d) => addDays(d, 7 * n))} />
      <ul className="flex flex-col gap-1">
        {daysFrom(from, 7).map((date) => {
          const label = dayLabel(date, now);
          return (
            <li key={date} className="flex items-center gap-2">
              <span className="micro-label w-20 shrink-0 truncate">{label}</span>
              {MOMENTS.map((moment) => {
                const slot = plan.data?.slots.find((s) => s.date === date && s.moment === moment);
                return (
                  <button
                    key={moment}
                    type="button"
                    disabled={!slot || plan.isPlaceholderData}
                    onClick={() => {
                      if (!slot) return;
                      const entries = slot.entries.map((e) => ({ mealId: e.mealId, recipeId: e.recipeId }));
                      setSlot.mutate({ date, moment, entries: [...entries, { mealId, recipeId }] });
                      toast.success(`Planifié · ${label.toLowerCase()}, ${MOMENT_LABELS[moment].toLowerCase()}`);
                      onDone();
                    }}
                    className="flex h-9 min-w-0 flex-1 flex-col justify-center rounded-sm border border-border px-2 text-left outline-none hover:bg-subtle focus-visible:ring-2 focus-visible:ring-brand max-md:h-11"
                  >
                    <span className="micro-label">{MOMENT_LABELS[moment]}</span>
                    {slot && slot.entries.length > 0 && (
                      <span className="truncate text-[11px] leading-tight text-muted-foreground">
                        {slot.entries.map((e) => e.mealName).join(" + ")}
                      </span>
                    )}
                  </button>
                );
              })}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
