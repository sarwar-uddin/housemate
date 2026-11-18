import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { addMonths, monthOf, todayInDhaka } from "@/domain/dates";
import { BillForm } from "@/modules/bills/components/bill-form";
import { getExpenseFormData } from "@/modules/expenses/queries";
import { requireMembership } from "@/modules/households/queries";

export default function NewBillPage() {
  return (
    <Page title="Add a bill">
      <Suspense fallback={<Loading />}>
        <NewBill />
      </Suspense>
    </Page>
  );
}

async function NewBill() {
  const me = await requireMembership();
  if (me.role !== "admin") redirect("/expenses/bills");
  const { categories, residents } = await getExpenseFormData(me.householdId);
  const month = monthOf(todayInDhaka());
  const first = categories.find((c) => c.kind === "fixed");
  return (
    <BillForm
      householdId={me.householdId}
      categories={categories}
      residents={residents}
      months={[month, addMonths(month, 1)]}
      initial={{
        billId: null,
        categoryId: first?.id ?? "",
        name: first?.name ?? "",
        expected: "",
        dueDay: "7",
        active: true,
        method: "fixed_amount",
        percents: {},
        amounts: {},
        notes: "",
      }}
    />
  );
}
