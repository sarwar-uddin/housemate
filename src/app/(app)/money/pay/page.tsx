import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { todayInDhaka } from "@/domain/dates";
import { getExpenseFormData } from "@/modules/expenses/queries";
import { requireMembership } from "@/modules/households/queries";
import { PaymentForm } from "@/modules/payments/components/payment-form";

export default function PayPage() {
  return (
    <Page title="Record a payment">
      <Suspense fallback={<Loading />}>
        <Pay />
      </Suspense>
    </Page>
  );
}

async function Pay() {
  const me = await requireMembership();
  const { residents, usesFund } = await getExpenseFormData(me.householdId);
  return (
    <PaymentForm
      householdId={me.householdId}
      me={me.memberId}
      residents={residents.map((r) => ({ id: r.id, name: r.name }))}
      usesFund={usesFund}
      canRunFund={me.isManager || me.role === "admin"}
      today={todayInDhaka()}
    />
  );
}
