import Link from "next/link";
import { Suspense } from "react";
import { Loading, Page } from "@/components/page";
import { dhakaDateTime } from "@/domain/dates";
import { getExpenseFormData } from "@/modules/expenses/queries";
import { requireMembership } from "@/modules/households/queries";
import { ShoppingList } from "@/modules/shopping/components/shopping-list";
import { getShopping } from "@/modules/shopping/queries";

export default function ShoppingPage() {
  return (
    <Page title="To-buy list">
      <Suspense fallback={<Loading />}>
        <Shopping />
      </Suspense>
    </Page>
  );
}

async function Shopping() {
  const me = await requireMembership();
  const [{ open, bought }, { residents }] = await Promise.all([
    getShopping(me.householdId),
    getExpenseFormData(me.householdId),
  ]);
  const names = new Map(residents.map((r) => [r.id, r.name]));
  return (
    <>
      <ShoppingList
        items={open}
        residents={residents.map((r) => ({ id: r.id, name: r.name }))}
        me={me.memberId}
      />
      {bought.length > 0 && (
        <section aria-labelledby="bought" className="flex flex-col gap-2">
          <h2 id="bought" className="font-medium">
            Bought lately
          </h2>
          <ul className="flex flex-col gap-1 text-sm">
            {bought.map((b) => (
              <li key={b.id} className="flex justify-between gap-3">
                <span>
                  {b.name}
                  {b.quantity && (
                    <span className="text-muted-foreground">
                      {" "}
                      · {b.quantity}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-muted-foreground">
                  {names.get(b.boughtBy ?? "") ?? "someone"},{" "}
                  {b.boughtAt ? dhakaDateTime(b.boughtAt).split(",")[0] : ""}
                  {b.expenseId && (
                    <>
                      {" · "}
                      <Link
                        href={`/expenses/${b.expenseId}`}
                        className="text-primary"
                      >
                        cost
                      </Link>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
