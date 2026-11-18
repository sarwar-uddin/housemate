import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { todayInDhaka } from "@/domain/dates";
import { getExpenseFormData } from "@/modules/expenses/queries";
import { requireMembership } from "@/modules/households/queries";
import { PaymentForm } from "@/modules/payments/components/payment-form";

export default function PayPage({ searchParams }: PageProps<"/money/pay">) {
  return (
    <Page title="Record a payment">
      <Suspense fallback={<Loading />}>
        <Pay searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function Pay({
  searchParams,
}: Pick<PageProps<"/money/pay">, "searchParams">) {
  const [me, params] = await Promise.all([requireMembership(), searchParams]);
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  const kind = str(params.kind);
  const { residents, usesFund } = await getExpenseFormData(me.householdId);
  return (
    <PaymentForm
      householdId={me.householdId}
      me={me.memberId}
      residents={residents.map((r) => ({ id: r.id, name: r.name }))}
      usesFund={usesFund}
      canRunFund={me.isManager || me.role === "admin"}
      today={todayInDhaka()}
      initial={{
        kind:
          kind === "contribution" ||
          kind === "paid" ||
          kind === "received" ||
          kind === "fund_payout"
            ? kind
            : undefined,
        person: str(params.person),
        amount: str(params.amount),
      }}
    />
  );
}
