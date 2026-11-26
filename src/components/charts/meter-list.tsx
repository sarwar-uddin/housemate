import { cn } from "@/lib/utils";
import { VIZ } from "./viz";

export type Meter = {
  key: string;
  label: string;
  /** e.g. "৳2,000 of ৳3,300" */
  figure: string;
  /** short state shown with an icon, e.g. "Paid" — never color alone */
  done?: string;
  /** 0..1 */
  fill: number;
};

/**
 * A meter per row: name, figure, and a bar filled against that row's own
 * limit, bars aligned. The text carries the numbers; the bar is decoration.
 */
export function MeterList({
  meters,
  label,
}: {
  meters: readonly Meter[];
  label: string;
}) {
  return (
    <ul aria-label={label} className={cn("flex flex-col gap-3", VIZ)}>
      {meters.map((m) => (
        <li key={m.key} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{m.label}</span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {m.figure}
              {m.done && (
                <span className="ml-1.5 font-medium text-foreground">
                  <span aria-hidden>✓ </span>
                  {m.done}
                </span>
              )}
            </span>
          </div>
          <div
            aria-hidden
            className="h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-r bg-(--viz-series)"
              style={{ width: `${Math.max(0, Math.min(1, m.fill)) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
