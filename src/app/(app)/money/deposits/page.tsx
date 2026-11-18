import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { dayLabel, monthLabel, monthOf, todayInDhaka } from "@/domain/dates";
import { formatTaka } from "@/domain/money";
import { getExpenseFormData } from "@/modules/expenses/queries";
import { requireMembership } from "@/modules/households/queries";
import { DepositsForm } from "@/modules/payments/components/deposits-form";
import { getDepositTargets } from "@/modules/payments/queries";

export default function DepositsPage() {
  return (
    <Page title="Monthly deposits">
      <Suspense fallback={<Loading />}>
        <Deposits />
      </Suspense>
    </Page>
  );
}

const plain = (p: number) => (p ? formatTaka(p).replace("৳", "") : "");

async function Deposits() {
  const me = await requireMembership();
  if (!(me.isManager || me.role === "admin")) redirect("/money");
  const month = monthOf(todayInDhaka());
  const [{ residents }, deposits] = await Promise.all([
    getExpenseFormData(me.householdId),
    getDepositTargets(me.householdId, month),
  ]);
  const source = deposits.targets.length
    ? deposits.targets
    : deposits.lastMonth;
  return (
    <>
      <p className="text-muted-foreground">
        How much each person should put into the fund for {monthLabel(month)},
        by {dayLabel(deposits.dueDate)}.
        {!deposits.targets.length &&
          deposits.lastMonth.length > 0 &&
          " Filled in from last month."}
      </p>
      <DepositsForm
        householdId={me.householdId}
        month={month}
        residents={residents.map((r) => ({ id: r.id, name: r.name }))}
        initial={Object.fromEntries(
          source.map((t) => [t.memberId, plain(t.amount)]),
        )}
      />
    </>
  );
}
