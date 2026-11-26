import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import {
  addMonths,
  dayLabel,
  isValidDate,
  monthLabel,
  monthOf,
  todayInDhaka,
} from "@/domain/dates";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/modules/auth/session";
import { getExpenseFormData } from "@/modules/expenses/queries";
import { requireMembership } from "@/modules/households/queries";
import {
  DecideForm,
  ReverseForm,
} from "@/modules/payments/components/decide-form";
import { FixPaymentForm } from "@/modules/payments/components/fix-form";
import {
  decidedBy,
  METHOD_LABEL,
  paymentNote,
  paymentSentence,
  undoConfirmer,
  undoCountsAtOnce,
} from "@/modules/payments/labels";
import { getPayments } from "@/modules/payments/queries";

export default function PaymentsPage({
  searchParams,
}: PageProps<"/money/payments">) {
  return (
    <Page title="Payments">
      <Suspense fallback={<Loading />}>
        <Payments searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

const navButton =
  "flex size-12 items-center justify-center rounded-full border aria-disabled:pointer-events-none aria-disabled:opacity-30";
const STATUS: Record<string, string> = {
  pending: "Waiting",
  confirmed: "Confirmed",
  rejected: "Rejected",
};

async function Payments({
  searchParams,
}: Pick<PageProps<"/money/payments">, "searchParams">) {
  const me = await requireMembership();
  const thisMonth = monthOf(todayInDhaka());
  const { m } = await searchParams;
  const requested = typeof m === "string" ? `${m}-01` : "";
  const month =
    isValidDate(requested) && requested <= thisMonth ? requested : thisMonth;
  const [payments, form, user] = await Promise.all([
    getPayments(me.householdId, month),
    getExpenseFormData(me.householdId),
    getCurrentUser(),
  ]);
  const today = todayInDhaka();
  // A waiting payment can be edited by whoever recorded it, or an admin
  // (the payments trigger enforces the same).
  const canEdit = (p: (typeof payments)[number]) =>
    p.status === "pending" &&
    !p.reversalOf &&
    (p.createdBy === user.id || me.role === "admin");
  const names = new Map(form.residents.map((r) => [r.id, r.name]));
  const canDecideDeposits = me.isManager || me.role === "admin";
  const mineToDecide = (p: (typeof payments)[number]) =>
    p.status === "pending" &&
    (p.kind === "contribution"
      ? canDecideDeposits && p.from !== null
      : p.to === me.memberId);
  const waiting = payments.filter(mineToDecide);
  const rest = payments.filter((p) => !mineToDecide(p));
  const isCurrent = month === thisMonth;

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
          href={`/money/payments?m=${addMonths(month, -1).slice(0, 7)}`}
          className={navButton}
          aria-label="Previous month"
        >
          <ChevronLeft aria-hidden className="size-6" />
        </Link>
        <p className="text-lg font-medium">{monthLabel(month)}</p>
        <Link
          href={`/money/payments?m=${addMonths(month, 1).slice(0, 7)}`}
          className={navButton}
          aria-label="Next month"
          aria-disabled={isCurrent}
          tabIndex={isCurrent ? -1 : undefined}
        >
          <ChevronRight aria-hidden className="size-6" />
        </Link>
      </nav>

      <Link
        href="/money/pay"
        className="flex h-12 items-center justify-center rounded-lg bg-primary text-base font-medium text-primary-foreground"
      >
        Record a payment
      </Link>

      {waiting.length > 0 && (
        <section aria-labelledby="waiting" className="flex flex-col gap-2">
          <h2 id="waiting" className="font-medium">
            Waiting for you to confirm
          </h2>
          <ul className="flex flex-col gap-3">
            {waiting.map((p) => (
              <li
                key={p.id}
                id={`payment-${p.id}`}
                aria-label={paymentSentence(p, names)}
                className="flex scroll-mt-4 flex-col gap-3 rounded-xl border border-primary/50 p-4 target:bg-primary/10"
              >
                <div>
                  <p className="font-medium">{paymentSentence(p, names)}</p>
                  <p className="text-sm text-muted-foreground">
                    {dayLabel(p.paidOn)} · {METHOD_LABEL[p.method]}
                    {p.reference && ` · ${p.reference}`}
                    {paymentNote(p.description) &&
                      ` · ${paymentNote(p.description)}`}
                  </p>
                </div>
                <DecideForm paymentId={p.id} />
                {canEdit(p) && (
                  <FixPaymentForm
                    payment={p}
                    mode="edit"
                    today={today}
                    confirmer={decidedBy(p, names, form.managerName)}
                  />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="all-payments" className="flex flex-col gap-2">
        <h2 id="all-payments" className="font-medium">
          {waiting.length > 0 ? "Other payments" : "All payments"}
        </h2>
        {rest.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {waiting.length > 0
              ? "No other payments this month."
              : "None this month."}
          </p>
        )}
        {rest.length > 0 && (
          <ul className="flex flex-col divide-y rounded-xl border">
            {rest.map((p) => {
              const party = p.from === me.memberId || p.to === me.memberId;
              const canReverse =
                p.status === "confirmed" &&
                !p.reversed &&
                !p.reversalOf &&
                (party ||
                  me.role === "admin" ||
                  (p.kind !== "settlement" && canDecideDeposits));
              return (
                <li
                  key={p.id}
                  id={`payment-${p.id}`}
                  aria-label={paymentSentence(p, names)}
                  className="flex scroll-mt-4 flex-col gap-2 p-4 target:bg-primary/10"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p
                      className={cn(
                        "font-medium",
                        p.status === "rejected" && "line-through",
                      )}
                    >
                      {paymentSentence(p, names)}
                    </p>
                    <span
                      className={cn(
                        "shrink-0 rounded-full border px-2 py-0.5 text-xs",
                        p.status === "confirmed" &&
                          "border-primary text-primary",
                        p.status === "pending" &&
                          "border-amber-600 text-amber-700 dark:text-amber-400",
                      )}
                    >
                      {STATUS[p.status]}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {dayLabel(p.paidOn)} · {METHOD_LABEL[p.method]}
                    {p.reference && ` · ${p.reference}`}
                    {paymentNote(p.description) &&
                      ` · ${paymentNote(p.description)}`}
                    {p.status === "pending" &&
                      ` · waiting for ${decidedBy(p, names, form.managerName)}`}
                    {p.status === "rejected" &&
                      p.rejectionReason &&
                      ` · rejected: ${p.rejectionReason}`}
                    {p.undo === "confirmed" && " · undone"}
                    {p.undo === "pending" && " · undo waiting to be confirmed"}
                  </p>
                  {canEdit(p) && (
                    <FixPaymentForm
                      payment={p}
                      mode="edit"
                      today={today}
                      confirmer={decidedBy(p, names, form.managerName)}
                    />
                  )}
                  {canReverse && (
                    <FixPaymentForm
                      payment={p}
                      mode="correct"
                      today={today}
                      confirmer={decidedBy(p, names, form.managerName)}
                    />
                  )}
                  {canReverse && (
                    <ReverseForm
                      paymentId={p.id}
                      countsAtOnce={undoCountsAtOnce(p, {
                        memberId: me.memberId,
                        canRunFund: canDecideDeposits,
                      })}
                      confirmer={undoConfirmer(p, names, form.managerName)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
