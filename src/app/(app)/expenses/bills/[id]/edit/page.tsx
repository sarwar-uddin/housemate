import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { ruleFor } from "@/domain/bills";
import { addMonths, monthOf, todayInDhaka } from "@/domain/dates";
import { formatTaka } from "@/domain/money";
import { BillForm } from "@/modules/bills/components/bill-form";
import { getBill } from "@/modules/bills/queries";
import { getExpenseFormData } from "@/modules/expenses/queries";
import { requireMembership } from "@/modules/households/queries";

export default function EditBillPage({
  params,
}: PageProps<"/expenses/bills/[id]/edit">) {
  return (
    <Page title="Change bill">
      <Suspense fallback={<Loading />}>
        <EditBill params={params} />
      </Suspense>
    </Page>
  );
}

const UUID = /^[0-9a-f-]{36}$/i;
const plain = (p: number) => formatTaka(p).replace("৳", "");

async function EditBill({
  params,
}: Pick<PageProps<"/expenses/bills/[id]/edit">, "params">) {
  const [me, { id }] = await Promise.all([requireMembership(), params]);
  if (me.role !== "admin") redirect("/expenses/bills");
  if (!UUID.test(id)) notFound();
  const [bill, { categories, residents }] = await Promise.all([
    getBill(me.householdId, id),
    getExpenseFormData(me.householdId),
  ]);
  if (!bill) notFound();
  const month = monthOf(todayInDhaka());
  const rule = ruleFor(bill.rules, addMonths(month, 1));
  return (
    <BillForm
      householdId={me.householdId}
      categories={categories}
      residents={residents}
      months={[month, addMonths(month, 1)]}
      initial={{
        billId: bill.id,
        categoryId: bill.categoryId,
        name: bill.name,
        expected: plain(bill.expected),
        dueDay: String(bill.dueDay),
        active: bill.active,
        method: rule?.method ?? "fixed_amount",
        percents: Object.fromEntries(
          (rule?.shares ?? []).map((s) => [
            s.memberId,
            s.basisPoints ? String(s.basisPoints / 100) : "",
          ]),
        ),
        amounts: Object.fromEntries(
          (rule?.shares ?? []).map((s) => [
            s.memberId,
            s.amount ? plain(s.amount) : "",
          ]),
        ),
        notes: bill.notes ?? "",
      }}
    />
  );
}
