"use client";

import { useEffect, useRef, useState } from "react";
import { axisTaka, niceTicks } from "@/domain/insights";
import { cn } from "@/lib/utils";
import { VIZ } from "./viz";

export type LinePoint = {
  /** x-axis label, e.g. "Nov" */
  label: string;
  /** poisha */
  value: number;
  /** tooltip and table text, e.g. "November 2026 · You're owed ৳840" */
  tip: string;
  /** direct label at the line's end, e.g. "৳840" */
  end: string;
};

const HEIGHT = 168;
const M = { top: 14, right: 12, bottom: 24, left: 48 };

/**
 * One series over months. 2px line, 8px dots with a surface ring, recessive
 * hairline grid, value printed at the end only. Hover / touch / arrow keys
 * move a crosshair with a tooltip. The table view below carries every value.
 */
export function LineChart({
  points,
  summary,
  tableCaption,
  includeZero = true,
}: {
  points: readonly LinePoint[];
  /** one sentence the chart stands for (screen readers, and shown) */
  summary: string;
  tableCaption: string;
  /** keep ৳0 on the axis (a balance); false lets a rate's axis hug the data */
  includeZero?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  // a phone-sized first guess; measured for real once mounted
  const [width, setWidth] = useState(280);
  const [active, setActive] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(200, Math.round(entry.contentRect.width)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const values = points.map((p) => p.value);
  const ticks = niceTicks(Math.min(...values), Math.max(...values), {
    includeZero,
  });
  const lo = ticks[0] as number;
  const hi = ticks.at(-1) as number;
  const compact = Math.max(Math.abs(lo), Math.abs(hi)) >= 10_000_00;
  const plotW = width - M.left - M.right;
  const plotH = HEIGHT - M.top - M.bottom;
  const x = (i: number) =>
    M.left +
    (points.length === 1 ? plotW / 2 : (i * plotW) / (points.length - 1));
  const y = (v: number) => M.top + plotH - ((v - lo) / (hi - lo || 1)) * plotH;
  const d = points
    .map(
      (p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`,
    )
    .join("");
  // label every month when there's room, else every 2nd/3rd; the last month
  // always, and a regular label too close to it gives way
  const every = Math.max(1, Math.ceil(points.length / Math.floor(plotW / 44)));
  const last = points.length - 1;
  const labelled = (i: number) =>
    i === last || (i % every === 0 && last - i >= every);

  const nearest = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || points.length === 0) return null;
    const px = clientX - rect.left;
    let best = 0;
    for (let i = 1; i < points.length; i++)
      if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    return best;
  };

  const shown = active ?? null;
  const tip = shown === null ? null : points[shown];

  return (
    <div className={cn("flex flex-col gap-2", VIZ)}>
      <p className="text-sm text-muted-foreground">{summary}</p>
      {/* A slider over the months: arrow keys move the crosshair and the value
          text reads that month out. The drawing itself is decorative. */}
      <div
        ref={box}
        role="slider"
        aria-label={`${tableCaption}: use the arrow keys to read each month`}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={active ?? last}
        aria-valuetext={points[active ?? last]?.tip}
        tabIndex={0}
        className="relative w-full rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            const step = e.key === "ArrowRight" ? 1 : -1;
            setActive((a) =>
              Math.max(
                0,
                Math.min(last, (a ?? (step > 0 ? -1 : last + 1)) + step),
              ),
            );
          } else if (e.key === "Escape") setActive(null);
        }}
      >
        <svg
          aria-hidden
          width={width}
          height={HEIGHT}
          className="block max-w-full touch-pan-y"
          onPointerMove={(e) => setActive(nearest(e.clientX))}
          onPointerDown={(e) => setActive(nearest(e.clientX))}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setActive(null);
          }}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={M.left}
                x2={width - M.right}
                y1={y(t)}
                y2={y(t)}
                className={
                  t === 0 ? "stroke-muted-foreground/50" : "stroke-border"
                }
                strokeWidth={1}
                shapeRendering="crispEdges"
              />
              <text
                x={M.left - 6}
                y={y(t)}
                dy="0.32em"
                textAnchor="end"
                className="fill-muted-foreground text-[11px] tabular-nums"
              >
                {axisTaka(t, compact)}
              </text>
            </g>
          ))}
          {points.map((p, i) =>
            labelled(i) ? (
              <text
                // biome-ignore lint/suspicious/noArrayIndexKey: months are in a fixed order
                key={i}
                x={x(i)}
                y={HEIGHT - 6}
                textAnchor={i === last && points.length > 1 ? "end" : "middle"}
                className="fill-muted-foreground text-[11px]"
              >
                {p.label}
              </text>
            ) : null,
          )}
          {shown !== null && (
            <line
              x1={x(shown)}
              x2={x(shown)}
              y1={M.top}
              y2={M.top + plotH}
              className="stroke-muted-foreground/60"
              strokeWidth={1}
              shapeRendering="crispEdges"
            />
          )}
          {points.length > 1 && (
            <path
              d={d}
              fill="none"
              className="stroke-(--viz-series)"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {points.map((p, i) => (
            <circle
              // biome-ignore lint/suspicious/noArrayIndexKey: months are in a fixed order
              key={i}
              cx={x(i)}
              cy={y(p.value)}
              r={shown === i ? 5.5 : 4}
              className="fill-(--viz-series) stroke-background"
              strokeWidth={2}
            />
          ))}
          {points.length > 0 && shown === null && (
            // the value at the line's end, left of the last dot, with a
            // surface halo so it stays legible where it crosses the line
            <text
              x={points.length > 1 ? x(last) - 10 : x(last)}
              y={
                points.length > 1
                  ? y(points[last]?.value ?? 0)
                  : y(points[last]?.value ?? 0) - 12
              }
              dy={points.length > 1 ? "0.32em" : undefined}
              textAnchor={points.length > 1 ? "end" : "middle"}
              className="fill-foreground stroke-background text-xs font-medium tabular-nums"
              strokeWidth={4}
              paintOrder="stroke"
              strokeLinejoin="round"
            >
              {points[last]?.end}
            </text>
          )}
        </svg>
        {tip && shown !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 z-10 max-w-[14rem] rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md"
            style={{
              left: Math.min(
                Math.max(0, x(shown) - 80),
                Math.max(0, width - 224),
              ),
            }}
          >
            {tip.tip}
          </div>
        )}
      </div>
      <button
        type="button"
        className="self-start text-xs text-primary"
        aria-expanded={showTable}
        onClick={() => setShowTable((s) => !s)}
      >
        {showTable ? "Hide the numbers" : "Show the numbers"}
      </button>
      {showTable && (
        <table className="w-full text-sm">
          <caption className="sr-only">{tableCaption}</caption>
          <tbody className="divide-y">
            {points.map((p, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: months are in a fixed order
              <tr key={i}>
                <td className="py-1">{p.tip}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
