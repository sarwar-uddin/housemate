import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { ruleFor } from "@/domain/bills";
import { addMonths, monthOf, todayInDhaka } from "@/domain/dates";
import { RecordBillForm } from "@/modules/bills/components/record-form";
import { getBill } from "@/modules/bills/queries";
import { getExpenseFormData } from "@/modules/expenses/queries";
import { requireMembership } from "@/modules/households/queries";

export default function RecordBillPage({
  params,
}: PageProps<"/expenses/bills/[id]/record">) {
  return (
    <Page title="Record a bill">
      <Suspense fallback={<Loading />}>
        <RecordBill params={params} />
      </Suspense>
    </Page>
  );
}

const UUID = /^[0-9a-f-]{36}$/i;

async function RecordBill({
  params,
}: Pick<PageProps<"/expenses/bills/[id]/record">, "params">) {
  const [me, { id }] = await Promise.all([requireMembership(), params]);
  if (!UUID.test(id)) notFound();
  const [bill, form] = await Promise.all([
    getBill(me.householdId, id),
    getExpenseFormData(me.householdId),
  ]);
  if (!bill) notFound();
  const today = todayInDhaka();
  const month = monthOf(today);
  const rule = ruleFor(bill.rules, month);
  if (!rule) notFound();
  return (
    <RecordBillForm
      householdId={me.householdId}
      bill={{ id: bill.id, name: bill.name, expected: bill.expected }}
      rule={rule}
      residents={form.residents}
      usesFund={form.usesFund}
      managerName={form.managerName}
      today={today}
      forMonths={[addMonths(month, -1), month]}
    />
  );
}
