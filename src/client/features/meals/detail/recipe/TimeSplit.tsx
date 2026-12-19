import type { RecipeTimes } from "@shared/calc/times";
import { formatDuration } from "@/lib/formatting/format";

/** Work, cooking and rest on one line; nothing when there are not at least two to tell apart. */
export function TimeSplit({ times }: { times: RecipeTimes }) {
  const parts = [
    { label: "Préparation", minutes: times.prepMin },
    { label: "Cuisson", minutes: times.cookMin },
    { label: "Repos", minutes: times.restMin },
  ].filter((part) => !!part.minutes);
  if (parts.length < 2) return null;
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-dim">
      {parts.map(({ label, minutes }) => (
        <span key={label} className="whitespace-nowrap">
          {label} <b className="text-foreground tabular-nums">{formatDuration(minutes!)}</b>
        </span>
      ))}
    </p>
  );
}
