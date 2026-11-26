import { cn } from "@/lib/utils";
import { VIZ } from "./viz";

const W = 120;
const H = 36;
const PAD = 5;

/**
 * A small trend line, no axes: recessive gray for the past, the series hue
 * for the latest point. A solid hairline marks zero when the line crosses it.
 * Decorative: the caller gives the sentence it stands for as `label`.
 */
export function Sparkline({
  values,
  label,
  className,
}: {
  values: readonly number[];
  label: string;
  className?: string;
}) {
  if (values.length < 2) return null;
  const lo = Math.min(...values, 0);
  const hi = Math.max(...values, 0);
  const span = hi - lo || 1;
  const x = (i: number) => PAD + (i * (W - PAD * 2)) / (values.length - 1);
  const y = (v: number) => H - PAD - ((v - lo) / span) * (H - PAD * 2);
  const d = values
    .map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join("");
  const last = values.length - 1;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${W} ${H}`}
      className={cn("h-9 w-[7.5rem] overflow-visible", VIZ, className)}
    >
      {lo < 0 && hi > 0 && (
        <line
          x1={PAD}
          x2={W - PAD}
          y1={y(0)}
          y2={y(0)}
          className="stroke-border"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      )}
      <path
        d={d}
        fill="none"
        className="stroke-muted-foreground/60"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={x(last)}
        cy={y(values[last] as number)}
        r={4}
        className="fill-(--viz-series) stroke-background"
        strokeWidth={2}
      />
    </svg>
  );
}
