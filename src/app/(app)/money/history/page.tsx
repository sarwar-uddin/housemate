import Link from "next/link";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { monthLabel, monthOf, todayInDhaka } from "@/domain/dates";
import { formatTaka } from "@/domain/money";
import { cn } from "@/lib/utils";
import {
  agingSentence,
  balanceSentence,
  issueLine,
} from "@/modules/accounting/explain";
import { loadHistory } from "@/modules/accounting/queries";
import { requireMembership } from "@/modules/households/queries";
import { BalanceTrend } from "@/modules/insights/components/balance-trend";

export default function HistoryPage() {
  return (
    <Page title="Your history">
      <Suspense fallback={<Loading />}>
        <History />
      </Suspense>
    </Page>
  );
}

async function History() {
  const me = await requireMembership();
  const history = await loadHistory(me.householdId, monthOf(todayInDhaka()));
  const months = [...history].reverse();

  return (
    <>
      <Link href="/money" className="text-sm text-primary">
        ← Money
      </Link>
      <p className="text-muted-foreground">
        Each month: what you started with, your share, what you put in, and
        where you ended up. Whatever is left moves to the next month.
      </p>
      <BalanceTrend history={history} memberId={me.memberId} />
      {months.length === 0 && (
        <p className="text-muted-foreground">Nothing yet.</p>
      )}
      <ul className="flex flex-col gap-3">
        {months.map(({ month, finalized, result }) => {
          if (!result.ok) {
            return (
              <li
                key={month}
                aria-label={monthLabel(month)}
                className="rounded-xl border border-destructive/40 p-4 text-sm"
              >
                <p className="font-medium">{monthLabel(month)}</p>
                {result.issues.map((i) => (
                  <p key={i.message}>{issueLine(i, result.memberNames)}</p>
                ))}
              </li>
            );
          }
          const line = result.statement.lines.find(
            (l) => l.memberId === me.memberId,
          );
          if (!line) return null;
          const aging = agingSentence(line.origins, month);
          return (
            <li
              key={month}
              aria-label={monthLabel(month)}
              className="flex flex-col gap-2 rounded-xl border p-4"
            >
              <div className="flex items-baseline justify-between">
                <p className="font-medium">{monthLabel(month)}</p>
                <span className="text-xs text-muted-foreground">
                  {finalized ? "Closed" : "Open"}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                <dt className="text-muted-foreground">Started with</dt>
                <dd className="text-right tabular-nums">
                  {formatTaka(line.opening)}
                </dd>
                <dt className="text-muted-foreground">Your share</dt>
                <dd className="text-right tabular-nums">
                  {formatTaka(line.obligation)}
                </dd>
                <dt className="text-muted-foreground">You put in</dt>
                <dd className="text-right tabular-nums">
                  {formatTaka(line.credits)}
                </dd>
              </dl>
              <p
                className={cn(
                  "font-medium",
                  line.closing < 0 && "text-amber-700 dark:text-amber-400",
                  line.closing > 0 && "text-primary",
                )}
              >
                {balanceSentence(line.closing).replace(
                  "You're",
                  finalized ? "You were" : "You're",
                )}
              </p>
              {aging && (
                <p className="text-sm text-muted-foreground">{aging}</p>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
