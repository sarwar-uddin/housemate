"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { guardCall } from "@/lib/safe-action";
import { setDeposits } from "../actions";

export function DepositsForm({
  householdId,
  month,
  residents,
  initial,
}: {
  householdId: string;
  month: string;
  residents: { id: string; name: string }[];
  initial: Record<string, string>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [amounts, setAmounts] = useState(initial);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(undefined);
        start(async () => {
          const result = await guardCall(
            () => setDeposits({ householdId, month, amounts }),
            "Deposits saved",
          );
          if (!result.ok) setError(result.error);
          else router.push("/money");
        });
      }}
    >
      {residents.map((r) => (
        <div key={r.id} className="flex items-center gap-3">
          <Label htmlFor={`dep-${r.id}`} className="flex-1">
            {r.name}
            <span className="sr-only">'s deposit</span>
          </Label>
          <span className="text-muted-foreground">৳</span>
          <Input
            id={`dep-${r.id}`}
            inputMode="decimal"
            className="w-32 text-right"
            placeholder="0"
            value={amounts[r.id] ?? ""}
            onChange={(e) => setAmounts({ ...amounts, [r.id]: e.target.value })}
          />
        </div>
      ))}
      <p className="text-sm text-muted-foreground">
        Type each person's amount (rent differs, so there are no percentages
        here). Deposits are a request, not a bill: what each person really owes
        is worked out at month end.
      </p>
      <FormMessage error={error} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Saving…" : "Save deposits"}
      </Button>
    </form>
  );
}
