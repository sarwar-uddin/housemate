import { Sparkline } from "@/components/charts/sparkline";
import { balanceTrendSentence } from "@/domain/insights";
import { formatTaka } from "@/domain/money";
import { cn } from "@/lib/utils";
import { balanceSentence } from "@/modules/accounting/explain";
import type { MonthEntry } from "@/modules/accounting/queries";
import { balancePoints } from "../series";

/**
 * The home page's lead: where I stand as one big figure ("You owe" ৳480),
 * a sparkline of my balance over the last months, and what the house has
 * spent so far this month.
 */
export function HomeSummary({
  history,
  memberId,
  closing,
  spent,
}: {
  history: readonly MonthEntry[];
  memberId: string;
  /** my balance this month so far; null when it can't be worked out */
  closing: number | null;
  /** the household's spending this month so far; null when unknown */
  spent: number | null;
}) {
  const points = balancePoints(history, memberId).slice(-12);
  const verdict =
    closing === null
      ? null
      : closing === 0
        ? { label: "So far this month", figure: "Settled" }
        : closing < 0
          ? {
              label: "So far this month, you owe",
              figure: formatTaka(-closing),
            }
          : {
              label: "So far this month, you're owed",
              figure: formatTaka(closing),
            };
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          {/* screen readers get the plain sentence; the eye gets the figure */}
          {closing !== null && (
            <p className="sr-only">
              So far this month: {balanceSentence(closing)}
            </p>
          )}
          <p
            aria-hidden={closing !== null}
            className="text-sm text-muted-foreground"
          >
            {verdict ? verdict.label : "So far this month"}
          </p>
          <p
            aria-hidden={closing !== null}
            className={cn(
              // 48px where it fits; shrinks a little on the narrowest phones
              "text-[clamp(2.25rem,11vw,3rem)] leading-tight font-semibold tracking-tight tabular-nums",
              closing !== null &&
                closing < 0 &&
                "text-amber-700 dark:text-amber-400",
              closing !== null && closing > 0 && "text-primary",
            )}
          >
            {verdict ? verdict.figure : "No numbers yet"}
          </p>
        </div>
        {points.length >= 2 && (
          <div className="flex shrink-0 flex-col items-end gap-0.5">
            <Sparkline
              values={points.map((p) => p.value)}
              label={`Your balance by month. ${balanceTrendSentence(points)}`}
            />
            <span className="text-[11px] text-muted-foreground">
              last {points.length} months
            </span>
          </div>
        )}
      </div>
      {spent !== null && (
        <p className="text-sm text-muted-foreground">
          The house has spent{" "}
          <span className="font-medium text-foreground tabular-nums">
            {formatTaka(spent)}
          </span>{" "}
          so far this month
        </p>
      )}
    </div>
  );
}
