import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays } from "@shared/dates";
import { Button } from "@/components/ui/actions/button";
import { rangeLabel } from "@/lib/formatting/format";

interface WeekNavProps {
  /** the first of the 7 days shown */
  from: string;
  onShift: (weeks: number) => void;
}

export function WeekNav({ from, onShift }: WeekNavProps) {
  return (
    <div className="flex items-center">
      <Button variant="ghost" size="icon-sm" aria-label="7 jours plus tôt" onClick={() => onShift(-1)}>
        <ChevronLeft />
      </Button>
      <span className="min-w-28 text-center text-[15px] font-bold whitespace-nowrap tabular-nums">{rangeLabel(from, addDays(from, 6))}</span>
      <Button variant="ghost" size="icon-sm" aria-label="7 jours plus tard" onClick={() => onShift(1)}>
        <ChevronRight />
      </Button>
    </div>
  );
}
