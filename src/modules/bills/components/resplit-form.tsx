"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatTaka, parseTaka } from "@/domain/money";
import { guardCall } from "@/lib/safe-action";
import type { Resident } from "@/modules/expenses/queries";
import { resplitBill } from "../actions";

export function ResplitForm({
  expenseId,
  amount,
  residents,
}: {
  expenseId: string;
  amount: number;
  residents: Resident[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const entered = Object.values(amounts).reduce((t, a) => {
    const p = parseTaka(a);
    return t + (p.ok ? p.poisha : 0);
  }, 0);
  const left = amount - entered;

  return (
    <form
      className="flex flex-col gap-3 rounded-xl border border-amber-600/50 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        start(async () => {
          const result = await guardCall(
            () => resplitBill({ expenseId, amounts }),
            "Split saved",
          );
          if (!result.ok) setError(result.error);
          else router.refresh();
        });
      }}
    >
      <h2 className="font-medium">Split {formatTaka(amount)} by hand</h2>
      {residents.map((r) => (
        <div key={r.id} className="flex items-center gap-3">
          <Label htmlFor={`resplit-${r.id}`} className="flex-1">
            {r.name}
            <span className="sr-only">'s share</span>
          </Label>
          <span className="text-muted-foreground">৳</span>
          <Input
            id={`resplit-${r.id}`}
            inputMode="decimal"
            className="w-28 text-right"
            placeholder="0"
            value={amounts[r.id] ?? ""}
            onChange={(e) => setAmounts({ ...amounts, [r.id]: e.target.value })}
          />
        </div>
      ))}
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {left === 0
          ? "Adds up."
          : left > 0
            ? `${formatTaka(left)} still to share.`
            : `${formatTaka(-left)} too much.`}
      </p>
      <FormMessage error={error} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save split"}
      </Button>
    </form>
  );
}
