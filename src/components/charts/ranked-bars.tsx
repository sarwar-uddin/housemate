import { cn } from "@/lib/utils";
import { VIZ } from "./viz";

export type RankedBar = {
  key: string;
  label: string;
  /** the figure printed at the end of the row, e.g. "৳4,200 · 38%" */
  figure: string;
  /** 0..1 of the largest bar */
  fraction: number;
};

/**
 * Ranked horizontal bars, one hue, largest first. Each row is a name, its
 * figure and a thin bar underneath, so the text carries every value and the
 * bars only show proportion (they're hidden from screen readers).
 */
export function RankedBars({
  bars,
  label,
}: {
  bars: readonly RankedBar[];
  label: string;
}) {
  return (
    <ul aria-label={label} className={cn("flex flex-col gap-3", VIZ)}>
      {bars.map((b) => (
        <li key={b.key} className="flex flex-col gap-1" title={b.figure}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{b.label}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {b.figure}
            </span>
          </div>
          <div aria-hidden className="h-2 w-full">
            <div
              className="h-full rounded-r bg-(--viz-series)"
              style={{ width: `${Math.max(1, b.fraction * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
