import {
  CalendarCheck,
  HandCoins,
  ReceiptText,
  ShoppingCart,
  Utensils,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { ruleFor } from "@/domain/bills";
import {
  dayLabel,
  dhakaDateTime,
  monthLabel,
  monthOf,
  todayInDhaka,
} from "@/domain/dates";
import { depositStatus } from "@/domain/deposits";
import { formatTaka } from "@/domain/money";
import { cn } from "@/lib/utils";
import { balanceSentence } from "@/modules/accounting/explain";
import { loadHistory } from "@/modules/accounting/queries";
import { getActivity } from "@/modules/activity/queries";
import { getBillInstances, getBills } from "@/modules/bills/queries";
import { requireMembership } from "@/modules/households/queries";
import { getMealDay } from "@/modules/meals/queries";
import {
  getDepositTargets,
  getPayments,
  getWaitingForMe,
} from "@/modules/payments/queries";
import { getShopping } from "@/modules/shopping/queries";

export default function HomePage() {
  return (
    <Page title="Home">
      <Suspense fallback={<Loading />}>
        <Home />
      </Suspense>
    </Page>
  );
}

function Attention({
  href,
  icon,
  children,
}: {
  href: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <li>
      <Link href={href} className="flex min-h-12 items-center gap-3 p-4">
        <span aria-hidden className="text-amber-700 dark:text-amber-400">
          {icon}
        </span>
        <span className="flex-1">{children}</span>
        <span aria-hidden className="text-muted-foreground">
          ›
        </span>
      </Link>
    </li>
  );
}

const ordinal = (n: number) =>
  `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

async function Home() {
  const me = await requireMembership();
  const today = todayInDhaka();
  const month = monthOf(today);
  const canRunFund = me.isManager || me.role === "admin";

  const [
    history,
    deposits,
    payments,
    waiting,
    bills,
    recorded,
    mealDay,
    activity,
    shopping,
  ] = await Promise.all([
    loadHistory(me.householdId, month),
    getDepositTargets(me.householdId, month),
    getPayments(me.householdId, month),
    getWaitingForMe(me.householdId, me.memberId, canRunFund),
    getBills(me.householdId),
    getBillInstances(me.householdId, month),
    getMealDay(me.householdId, today),
    getActivity(me.householdId, { limit: 5 }),
    getShopping(me.householdId),
  ]);

  const current = history.at(-1);
  const result = current?.month === month ? current.result : null;
  const statement = result?.ok ? result.statement : null;
  const mine = statement?.lines.find((l) => l.memberId === me.memberId);
  const toClose =
    me.role === "admin"
      ? history.find((h) => h.month < month && !h.finalized)?.month
      : undefined;

  const depositLines = depositStatus(
    deposits.targets,
    payments
      .filter(
        (p) => p.kind === "contribution" && p.status === "confirmed" && p.from,
      )
      .map((p) => ({ memberId: p.from as string, amount: p.amount })),
  );
  const myDeposit = depositLines.find((d) => d.memberId === me.memberId);
  const depositsPaid = depositLines.filter((d) => d.remaining === 0).length;

  const billsDue = bills
    .filter((b) => b.active && ruleFor(b.rules, month) && !recorded.has(b.id))
    .sort((a, b) => a.dueDay - b.dueDay);
  const notLogged = mealDay.locked
    ? []
    : mealDay.people.filter((p) => !p.entry);
  const dayOfMonth = Number(today.slice(8, 10));

  const attention = [
    waiting.length > 0 && (
      <Attention
        key="pay"
        href="/money/payments"
        icon={<Wallet className="size-5" />}
      >
        {waiting.length === 1
          ? "A payment is"
          : `${waiting.length} payments are`}{" "}
        waiting for you to confirm
      </Attention>
    ),
    notLogged.length > 0 && (
      <Attention
        key="meals"
        href="/meals"
        icon={<Utensils className="size-5" />}
      >
        Today's meals: {notLogged.map((p) => p.name).join(", ")} not recorded
        yet
      </Attention>
    ),
    myDeposit && myDeposit.remaining > 0 && (
      <Attention
        key="deposit"
        href={`/money/pay?kind=contribution&amount=${myDeposit.remaining / 100}`}
        icon={<HandCoins className="size-5" />}
      >
        Your deposit: {formatTaka(myDeposit.remaining)} still to pay
        {today > deposits.dueDate ? " (it was due " : " by "}
        {dayLabel(deposits.dueDate)}
        {today > deposits.dueDate ? ")" : ""}
      </Attention>
    ),
    ...billsDue.map((b) => (
      <Attention
        key={`bill-${b.id}`}
        href={`/expenses/bills/${b.id}/record`}
        icon={<ReceiptText className="size-5" />}
      >
        {b.name}{" "}
        {b.dueDay < dayOfMonth
          ? `was due on the ${ordinal(b.dueDay)}`
          : `is due on the ${ordinal(b.dueDay)}`}{" "}
        · not recorded yet
      </Attention>
    )),
    shopping.open.some((i) => i.assignedTo === me.memberId) && (
      <Attention
        key="shopping"
        href="/shopping"
        icon={<ShoppingCart className="size-5" />}
      >
        To buy for the house:{" "}
        {shopping.open
          .filter((i) => i.assignedTo === me.memberId)
          .map((i) => i.name)
          .join(", ")}
      </Attention>
    ),
    toClose && (
      <Attention
        key="close"
        href={`/money/close?m=${toClose.slice(0, 7)}`}
        icon={<CalendarCheck className="size-5" />}
      >
        {monthLabel(toClose)} is over. Review and close it.
      </Attention>
    ),
  ].filter(Boolean);

  return (
    <>
      <p className="-mt-3 text-muted-foreground">
        {me.householdName} · {monthLabel(month)}
      </p>

      <section
        aria-label="Your month"
        className="flex flex-col gap-2 rounded-xl border p-4"
      >
        <p className="text-sm text-muted-foreground">So far this month</p>
        <p
          className={cn(
            "text-2xl font-semibold",
            mine && mine.closing < 0 && "text-amber-700 dark:text-amber-400",
            mine && mine.closing > 0 && "text-primary",
          )}
        >
          {mine ? balanceSentence(mine.closing) : "No numbers yet"}
        </p>
        {mine && (
          <p className="text-sm text-muted-foreground">
            Your share {formatTaka(mine.obligation)} · you've put in{" "}
            {formatTaka(mine.credits)}
          </p>
        )}
        {myDeposit && (
          <p className="text-sm">
            Deposit {formatTaka(myDeposit.paid)} of{" "}
            {formatTaka(myDeposit.target)} paid
            {myDeposit.remaining === 0 ? " ✓" : ""}
          </p>
        )}
        <Link href="/money" className="text-sm text-primary">
          How this is worked out →
        </Link>
      </section>

      {attention.length > 0 && (
        <section aria-labelledby="to-do" className="flex flex-col gap-2">
          <h2 id="to-do" className="font-medium">
            Needs doing
          </h2>
          <ul className="flex flex-col divide-y rounded-xl border border-amber-600/40">
            {attention}
          </ul>
        </section>
      )}

      <nav aria-label="Quick actions" className="grid grid-cols-2 gap-2">
        {[
          ["/meals", "Log meals", Utensils],
          ["/expenses/new", "Add expense", ReceiptText],
          ["/money/pay", "Record payment", HandCoins],
          ["/money", "Settle up", Wallet],
        ].map(([href, label, Icon]) => {
          const I = Icon as typeof Utensils;
          return (
            <Link
              key={href as string}
              href={href as string}
              className="flex h-20 flex-col items-center justify-center gap-1 rounded-xl border text-sm font-medium"
            >
              <I aria-hidden className="size-6 text-primary" />
              {label as string}
            </Link>
          );
        })}
      </nav>

      <section aria-labelledby="household" className="flex flex-col gap-2">
        <h2 id="household" className="font-medium">
          The household
        </h2>
        <dl className="grid grid-cols-2 gap-3 rounded-xl border p-4 text-sm">
          <div>
            <dt className="text-muted-foreground">Spent this month</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {statement
                ? formatTaka(
                    statement.totals.expenses + statement.setAsideAmount,
                  )
                : "–"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Cost per meal</dt>
            <dd className="text-lg font-semibold tabular-nums">
              {statement?.totals.costPerMeal
                ? formatTaka(statement.totals.costPerMeal)
                : "–"}
            </dd>
          </div>
          {depositLines.length > 0 && (
            <div className="col-span-2">
              <dt className="text-muted-foreground">Deposits</dt>
              <dd>
                {depositsPaid} of {depositLines.length} paid in full
                {depositLines
                  .filter((d) => d.remaining > 0)
                  .map((d) => (
                    <span
                      key={d.memberId}
                      className="block text-muted-foreground"
                    >
                      {result?.memberNames.get(d.memberId)}:{" "}
                      {formatTaka(d.remaining)} to go
                    </span>
                  ))}
              </dd>
            </div>
          )}
        </dl>
      </section>

      <section aria-labelledby="recent" className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <h2 id="recent" className="font-medium">
            Recent activity
          </h2>
          <Link href="/activity" className="text-sm text-primary">
            See all
          </Link>
        </div>
        {activity.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing yet.</p>
        ) : (
          <ol className="flex flex-col gap-2 text-sm">
            {activity.items.map((a) => (
              <li key={a.id} className="flex flex-col">
                <span>{a.summary}</span>
                <time
                  dateTime={a.createdAt}
                  className="text-xs text-muted-foreground"
                >
                  {dhakaDateTime(a.createdAt)}
                </time>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
