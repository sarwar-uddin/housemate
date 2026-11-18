import Link from "next/link";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import type { Issue } from "@/domain/accounting";
import {
  addMonths,
  isValidDate,
  monthLabel,
  monthOf,
  todayInDhaka,
} from "@/domain/dates";
import { suggestSettlements } from "@/domain/settlements";
import { cn } from "@/lib/utils";
import {
  balanceSentence,
  issueLine,
  suggestionSentence,
} from "@/modules/accounting/explain";
import { getPeriodStatus, loadHistory } from "@/modules/accounting/queries";
import { requireMembership } from "@/modules/households/queries";
import {
  FillMissingButton,
  FinalizeButton,
  ReopenForm,
  ReviewButton,
} from "@/modules/month-end/components/month-end-controls";
import { getDepositTargets } from "@/modules/payments/queries";

export default function ClosePage({ searchParams }: PageProps<"/money/close">) {
  return (
    <Page title="Month end">
      <Suspense fallback={<Loading />}>
        <Close searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

function fixLink(issue: Issue, month: string): string | null {
  if (issue.code === "MISSING_MEAL_RECORDS" && issue.dates?.[0])
    return `/meals?date=${issue.dates[0]}`;
  if (issue.code === "PENDING_PAYMENT")
    return `/money/payments?m=${month.slice(0, 7)}`;
  if (issue.expenseId) return `/expenses/${issue.expenseId}`;
  return null;
}

async function Close({
  searchParams,
}: Pick<PageProps<"/money/close">, "searchParams">) {
  const me = await requireMembership();
  const thisMonth = monthOf(todayInDhaka());
  const { m } = await searchParams;
  const requested = typeof m === "string" ? `${m}-01` : "";

  const history = await loadHistory(me.householdId, thisMonth, "provisional");
  // default: the earliest month that is over and not yet finalized, else this month
  const firstOpen = history.find(
    (h) => h.month < thisMonth && !h.finalized,
  )?.month;
  const month =
    isValidDate(requested) && requested <= thisMonth
      ? requested
      : (firstOpen ?? thisMonth);

  const finalHistory = await loadHistory(me.householdId, month, "final");
  const entry = finalHistory.at(-1);
  const status = entry?.month === month ? entry : null;
  const isAdmin = me.role === "admin";
  const over = month < thisMonth;
  const finalized = status?.finalized ?? false;
  const { usesFund } = await getDepositTargets(me.householdId, month);
  const label = monthLabel(month);
  const names = status?.result.memberNames ?? new Map<string, string>();
  const errors =
    status && !status.result.ok
      ? status.result.issues
      : status?.result.ok
        ? status.result.issues.filter((i) => i.severity === "error")
        : [];
  const latestFinalized = [...history]
    .reverse()
    .find((h) => h.finalized)?.month;
  const nextFinalized =
    history.find((h) => h.month === addMonths(month, 1))?.finalized ?? false;

  const state = await getPeriodStatus(me.householdId, month);

  return (
    <>
      <Link href="/money" className="text-sm text-primary">
        ← Money
      </Link>
      <nav
        aria-label="Choose a month"
        className="flex items-center justify-between"
      >
        <Link
          href={`/money/close?m=${addMonths(month, -1).slice(0, 7)}`}
          className="text-sm text-primary"
        >
          ← {monthLabel(addMonths(month, -1)).split(" ")[0]}
        </Link>
        <p className="text-lg font-medium">{label}</p>
        {month < thisMonth ? (
          <Link
            href={`/money/close?m=${addMonths(month, 1).slice(0, 7)}`}
            className="text-sm text-primary"
          >
            {monthLabel(addMonths(month, 1)).split(" ")[0]} →
          </Link>
        ) : (
          <span />
        )}
      </nav>

      <p className="flex items-center gap-2">
        <span
          className={cn(
            "rounded-full border px-3 py-1 text-sm",
            state === "finalized" && "border-primary text-primary",
            state === "review" &&
              "border-amber-600 text-amber-700 dark:text-amber-400",
          )}
        >
          {state === "finalized"
            ? "Finalized"
            : state === "review"
              ? "In review"
              : "Open"}
        </span>
        <span className="text-sm text-muted-foreground">
          {state === "finalized"
            ? "Locked. Balances have moved to the next month."
            : over
              ? "This month is over and can be closed."
              : "This month isn't over yet."}
        </span>
      </p>

      {!finalized && (
        <section aria-labelledby="checklist" className="flex flex-col gap-2">
          <h2 id="checklist" className="font-medium">
            Before it can be finalized
          </h2>
          {errors.length === 0 ? (
            <p className="rounded-xl border border-primary/50 p-4 text-sm">
              Everything is recorded and adds up.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {errors.map((i) => {
                const link = fixLink(i, month);
                return (
                  <li
                    key={`${i.code}-${i.memberId ?? ""}-${i.expenseId ?? ""}-${i.paymentId ?? ""}-${i.message}`}
                    className="flex flex-col gap-2 rounded-xl border border-amber-600/40 p-4 text-sm"
                  >
                    <p>{issueLine(i, names)}</p>
                    <div className="flex flex-wrap gap-2">
                      {link && (
                        <Link
                          href={link}
                          className="rounded-lg border px-3 py-2 text-primary"
                        >
                          Fix it
                        </Link>
                      )}
                      {isAdmin &&
                        i.code === "MISSING_MEAL_RECORDS" &&
                        i.memberId && (
                          <FillMissingButton
                            householdId={me.householdId}
                            memberId={i.memberId}
                            month={month}
                            name={names.get(i.memberId) ?? ""}
                          />
                        )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {status?.result.ok && (
        <section aria-labelledby="balances" className="flex flex-col gap-2">
          <h2 id="balances" className="font-medium">
            {finalized ? "Final balances" : "Balances if finalized now"}
          </h2>
          <ul className="flex flex-col divide-y rounded-xl border">
            {status.result.statement.lines
              .filter(
                (l) => l.closing !== 0 || l.obligation !== 0 || l.credits !== 0,
              )
              .map((l) => (
                <li key={l.memberId} className="flex justify-between gap-3 p-4">
                  <span>{names.get(l.memberId)}</span>
                  <span
                    className={cn(
                      "tabular-nums",
                      l.closing < 0 && "text-amber-700 dark:text-amber-400",
                    )}
                  >
                    {balanceSentence(l.closing, "X").replace(/^X (is |)/, "")}
                  </span>
                </li>
              ))}
          </ul>
          <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
            {suggestSettlements(
              status.result.statement.lines.map((l, idx) => ({
                memberId: l.memberId,
                closing: l.closing,
                sortOrder: idx,
              })),
              { usesFund },
            ).map((t) => (
              <li key={`${t.kind}-${t.from}-${t.to}`}>
                {suggestionSentence(t, names, me.memberId)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {isAdmin && !finalized && (
        <section className="flex flex-col gap-2">
          {state === "open" && (
            <ReviewButton
              householdId={me.householdId}
              month={month}
              review
              label="Start the month-end review"
            />
          )}
          {state === "review" &&
            over &&
            errors.length === 0 &&
            status?.result.ok && (
              <FinalizeButton
                householdId={me.householdId}
                month={month}
                label={label}
              />
            )}
          {state === "review" && !over && (
            <p className="text-sm text-muted-foreground">
              You can review now, and finalize once {label} is over.
            </p>
          )}
          {state === "review" && (
            <ReviewButton
              householdId={me.householdId}
              month={month}
              review={false}
              label="Stop reviewing (back to open)"
            />
          )}
        </section>
      )}

      {isAdmin && finalized && latestFinalized === month && !nextFinalized && (
        <ReopenForm householdId={me.householdId} month={month} />
      )}
      {!isAdmin && (
        <p className="text-sm text-muted-foreground">
          An admin closes the month.
        </p>
      )}
    </>
  );
}
