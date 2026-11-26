import Link from "next/link";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import type { Entry } from "@/domain/accounting/types";
import { dayLabel, monthLabel, monthOf, todayInDhaka } from "@/domain/dates";
import { depositStatus } from "@/domain/deposits";
import { formatTaka } from "@/domain/money";
import { suggestSettlements } from "@/domain/settlements";
import { cn } from "@/lib/utils";
import {
  agingSentence,
  balanceSentence,
  entryKey,
  entryLabel,
  issueLine,
  suggestionSentence,
} from "@/modules/accounting/explain";
import { loadMonth, type RecordDetail } from "@/modules/accounting/queries";
import { requireMembership } from "@/modules/households/queries";
import { SpendingCard } from "@/modules/insights/components/spending-card";
import { paymentNote } from "@/modules/payments/labels";
import {
  getDepositTargets,
  getPayments,
  getWaitingForMe,
} from "@/modules/payments/queries";

/** The expense or payment behind a balance line, if it has one. */
function recordDetail(
  e: Entry,
  details: Map<string, RecordDetail>,
): (RecordDetail & { id: string }) | null {
  const id =
    e.type === "payment"
      ? e.paymentId
      : e.type === "expense_share" || e.type === "expense_paid"
        ? e.expenseId
        : null;
  const d = id ? details.get(id) : undefined;
  return id && d ? { ...d, id } : null;
}

/**
 * One balance line's words: what it is, then when and the note, so two
 * "Deposit into the fund" lines can be told apart. Links to the record.
 */
function EntryText({
  label,
  detail,
  crossed,
}: {
  label: string;
  detail: (RecordDetail & { id: string }) | null;
  crossed: boolean;
}) {
  const note = detail?.kind === "payment" ? paymentNote(detail.note) : null;
  const text = (
    <>
      <span className={cn(crossed && "line-through")}>{label}</span>
      {detail && (
        <span className="text-xs">
          {" · "}
          {shortDay(detail.date)}
          {note && ` · ${note}`}
        </span>
      )}
      {crossed && " · undone"}
    </>
  );
  if (!detail) return <span className="text-muted-foreground">{text}</span>;
  const href =
    detail.kind === "expense"
      ? `/expenses/${detail.id}`
      : `/money/payments?m=${detail.date.slice(0, 7)}#payment-${detail.id}`;
  return (
    <Link
      href={href}
      className="text-muted-foreground underline-offset-4 hover:underline"
    >
      {text}
    </Link>
  );
}

/** "19 Nov" */
const shortDay = (date: string) => dayLabel(date).split(" ").slice(1).join(" ");

export default function MoneyPage() {
  return (
    <Page title="Money">
      <Suspense fallback={<Loading />}>
        <Money />
      </Suspense>
    </Page>
  );
}

async function Money() {
  const me = await requireMembership();
  const month = monthOf(todayInDhaka());
  const canRunFund = me.isManager || me.role === "admin";
  const [result, deposits, payments, waiting] = await Promise.all([
    loadMonth(me.householdId, month),
    getDepositTargets(me.householdId, month),
    getPayments(me.householdId, month),
    getWaitingForMe(me.householdId, me.memberId, canRunFund),
  ]);
  // A confirmed reversal and the payment it undoes cancel out. When both are
  // in this month, show the original crossed out and leave the payback off.
  const undone = new Set<string>();
  const paybacks = new Set<string>(); // reversals whose original is this month
  const inMonth = new Set(payments.map((p) => p.id));
  for (const p of payments) {
    if (p.reversalOf && p.status === "confirmed") {
      undone.add(p.reversalOf);
      if (inMonth.has(p.reversalOf)) paybacks.add(p.id);
    }
  }
  const depositLines = depositStatus(
    deposits.targets,
    payments
      .filter(
        (p) =>
          p.kind === "contribution" &&
          p.status === "confirmed" &&
          !undone.has(p.id) &&
          p.from,
      )
      .map((p) => ({ memberId: p.from as string, amount: p.amount })),
  );

  const actions = (
    <div className="flex flex-col gap-2">
      <Link
        href="/money/pay"
        className="flex h-12 items-center justify-center rounded-lg bg-primary text-base font-medium text-primary-foreground"
      >
        Record a payment
      </Link>
      <Link
        href="/money/payments"
        className="flex h-11 items-center justify-between rounded-lg border px-4 text-base"
      >
        <span>Payments</span>
        {waiting.length > 0 ? (
          <span className="rounded-full bg-primary px-2 text-sm text-primary-foreground">
            {waiting.length} waiting for you
          </span>
        ) : (
          <span className="text-sm text-muted-foreground">this month</span>
        )}
      </Link>
      <Link
        href="/money/close"
        className="flex h-11 items-center justify-between rounded-lg border px-4 text-base"
      >
        <span>Month end</span>
        <span className="text-sm text-muted-foreground">
          review and close a month
        </span>
      </Link>
      <Link
        href="/money/history"
        className="flex h-11 items-center justify-between rounded-lg border px-4 text-base"
      >
        <span>Your history</span>
        <span className="text-sm text-muted-foreground">month by month</span>
      </Link>
    </div>
  );

  const depositsCard = deposits.usesFund && (
    <section aria-labelledby="deposits" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <h2 id="deposits" className="font-medium">
          Deposits for {monthLabel(month).split(" ")[0]}
        </h2>
        {canRunFund && (
          <Link href="/money/deposits" className="text-sm text-primary">
            {deposits.targets.length ? "Change" : "Set deposits"}
          </Link>
        )}
      </div>
      {depositLines.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          The Manager hasn't set this month's deposits yet.
        </p>
      ) : (
        <ul className="flex flex-col divide-y rounded-xl border">
          {depositLines.map((d) => (
            <li
              key={d.memberId}
              className="flex items-center justify-between gap-3 p-4"
            >
              <div>
                <p className="font-medium">
                  {result.memberNames.get(d.memberId)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {formatTaka(d.paid)} of {formatTaka(d.target)} paid
                </p>
              </div>
              <p
                className={cn(
                  "text-right text-sm tabular-nums",
                  d.remaining > 0
                    ? "text-amber-700 dark:text-amber-400"
                    : "text-primary",
                )}
              >
                {d.remaining > 0
                  ? `${formatTaka(d.remaining)} to pay by ${dayLabel(deposits.dueDate)}`
                  : "Paid"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  if (!result.ok) {
    return (
      <>
        {actions}
        <section
          role="alert"
          className="flex flex-col gap-2 rounded-xl border border-destructive/40 p-4"
        >
          <h2 className="font-medium">The numbers can't be worked out yet</h2>
          <ul className="list-disc pl-5 text-sm">
            {result.issues.map((i) => (
              <li key={`${i.code}-${i.message}`}>
                {issueLine(i, result.memberNames)}
              </li>
            ))}
          </ul>
        </section>
        {depositsCard}
      </>
    );
  }

  const { statement: s, issues, memberNames } = result;
  const mine = s.lines.find((l) => l.memberId === me.memberId);
  const others = s.lines.filter(
    (l) =>
      l.memberId !== me.memberId &&
      (l.closing !== 0 || l.obligation !== 0 || l.credits !== 0),
  );
  const names = {
    expenses: result.expenseNames,
    payments: result.paymentNames,
  };
  const warnings = issues.filter((i) => i.severity === "warning");
  const suggestions = suggestSettlements(
    s.lines.map((l, i) => ({
      memberId: l.memberId,
      closing: l.closing,
      sortOrder: i,
    })),
    { usesFund: deposits.usesFund },
  );
  const plain = (p: number) => formatTaka(p).replace("৳", "").replace(/,/g, "");

  return (
    <>
      <p className="text-muted-foreground">
        {monthLabel(month)} so far · final at month end
        {result.openingIsEstimate &&
          " · last month isn't closed yet, so its balances are included as they stand"}
      </p>

      {mine && (
        <section
          aria-label="Your balance"
          className="flex flex-col gap-3 rounded-xl border p-4"
        >
          <p
            className={cn(
              "text-2xl font-semibold",
              mine.closing < 0 && "text-amber-700 dark:text-amber-400",
              mine.closing > 0 && "text-primary",
            )}
          >
            {balanceSentence(mine.closing)}
          </p>
          <ul className="flex flex-col gap-2 text-sm">
            {mine.entries
              .filter(
                (e) => !(e.type === "payment" && paybacks.has(e.paymentId)),
              )
              .map((e) => {
                const crossed = e.type === "payment" && undone.has(e.paymentId);
                return (
                  <li key={entryKey(e)} className="flex justify-between gap-3">
                    <EntryText
                      label={entryLabel(e, s, names)}
                      detail={recordDetail(e, result.details)}
                      crossed={crossed}
                    />
                    <span
                      className={cn(
                        "shrink-0 tabular-nums",
                        e.amount > 0 && !crossed && "text-primary",
                        crossed && "text-muted-foreground line-through",
                      )}
                    >
                      {e.amount > 0 ? "+" : ""}
                      {formatTaka(e.amount)}
                    </span>
                  </li>
                );
              })}
            {mine.entries.length === 0 && (
              <li className="text-muted-foreground">Nothing yet this month.</li>
            )}
          </ul>
          {agingSentence(mine.origins, month) && (
            <p className="text-sm text-amber-700 dark:text-amber-400">
              {agingSentence(mine.origins, month)}
            </p>
          )}
          <p className="border-t pt-2 text-sm text-muted-foreground">
            Your share {formatTaka(mine.obligation)} · you've put in{" "}
            {formatTaka(mine.credits)}
          </p>
        </section>
      )}

      {actions}

      {suggestions.length > 0 && (
        <section aria-labelledby="settle-up" className="flex flex-col gap-2">
          <h2 id="settle-up" className="font-medium">
            How to settle up
          </h2>
          <ul className="flex flex-col divide-y rounded-xl border">
            {suggestions.map((t) => {
              const link =
                t.kind === "contribution" && t.from === me.memberId
                  ? `/money/pay?kind=contribution&amount=${plain(t.amount)}`
                  : t.kind === "settlement" && t.from === me.memberId
                    ? `/money/pay?kind=paid&person=${t.to}&amount=${plain(t.amount)}`
                    : t.kind === "fund_payout" && canRunFund
                      ? `/money/pay?kind=fund_payout&person=${t.to}&amount=${plain(t.amount)}`
                      : null;
              return (
                <li
                  key={`${t.kind}-${t.from}-${t.to}`}
                  className="flex items-center justify-between gap-3 p-4"
                >
                  <span className={cn(t.optional && "text-muted-foreground")}>
                    {suggestionSentence(t, memberNames, me.memberId)}
                  </span>
                  {link && (
                    <Link
                      href={link}
                      className="shrink-0 rounded-lg border px-3 py-2 text-sm text-primary"
                    >
                      Record it
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="text-sm text-muted-foreground">
            Based on balances so far; the final numbers come at month end.
          </p>
        </section>
      )}

      {depositsCard}

      {others.length > 0 && (
        <section aria-labelledby="everyone" className="flex flex-col gap-2">
          <h2 id="everyone" className="font-medium">
            Everyone else
          </h2>
          <ul className="flex flex-col divide-y rounded-xl border">
            {others.map((l) => (
              <li key={l.memberId} className="flex justify-between gap-3 p-4">
                <span>{memberNames.get(l.memberId)}</span>
                <span
                  className={cn(
                    "tabular-nums",
                    l.closing < 0 && "text-amber-700 dark:text-amber-400",
                  )}
                >
                  {l.closing === 0
                    ? "settled"
                    : l.closing < 0
                      ? `owes ${formatTaka(-l.closing)}`
                      : `owed ${formatTaka(l.closing)}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="month-numbers" className="flex flex-col gap-2">
        <h2 id="month-numbers" className="font-medium">
          This month
        </h2>
        <dl className="grid grid-cols-2 gap-3 rounded-xl border p-4 text-sm">
          <div>
            <dt className="text-muted-foreground">Spent</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {formatTaka(s.totals.expenses + s.setAsideAmount)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Cost per meal</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {s.totals.costPerMeal === null
                ? "–"
                : formatTaka(s.totals.costPerMeal)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Groceries ÷ meals</dt>
            <dd className="tabular-nums">
              {formatTaka(s.totals.mealPool)} ÷ {s.totals.mealUnits}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Electricity</dt>
            <dd className="tabular-nums">{formatTaka(s.totals.electricity)}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-muted-foreground">
              Cash in the fund (by the records)
            </dt>
            <dd className="tabular-nums">{formatTaka(s.fund.closing)}</dd>
          </div>
        </dl>
      </section>

      <SpendingCard householdId={me.householdId} month={month} />

      {warnings.length > 0 && (
        <section aria-labelledby="not-counted" className="flex flex-col gap-2">
          <h2 id="not-counted" className="font-medium">
            Before the month can close
          </h2>
          <ul className="flex flex-col gap-1 rounded-xl border border-amber-600/40 p-4 text-sm">
            {warnings.map((w) => (
              <li
                key={`${w.code}-${w.memberId ?? ""}-${w.expenseId ?? ""}-${w.paymentId ?? ""}`}
              >
                {issueLine(w, memberNames)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
