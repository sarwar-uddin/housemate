"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type BillRule, billShares } from "@/domain/bills";
import { monthLabel } from "@/domain/dates";
import { formatTaka, parseTaka } from "@/domain/money";
import { guardCall } from "@/lib/safe-action";
import type { Resident } from "@/modules/expenses/queries";
import { recordBill } from "../actions";

const choice =
  "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-3 text-center text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:checked]:font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring";

export function RecordBillForm({
  householdId,
  bill,
  rule,
  residents,
  usesFund,
  managerName,
  today,
  forMonths,
}: {
  householdId: string;
  bill: { id: string; name: string; expected: number };
  rule: BillRule;
  residents: Resident[];
  usesFund: boolean;
  managerName: string | null;
  today: string;
  /** [last month, this month]: which month the bill is for (label only) */
  forMonths: string[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [amount, setAmount] = useState(
    formatTaka(bill.expected).replace("৳", ""),
  );
  const [paidOn, setPaidOn] = useState(today);
  const [forMonth, setForMonth] = useState(forMonths[0] ?? "");
  const [payer, setPayer] = useState(
    usesFund ? "fund" : (residents[0]?.id ?? ""),
  );
  const [reference, setReference] = useState("");

  const parsed = parseTaka(amount);
  const preview =
    parsed.ok && parsed.poisha > 0
      ? billShares(parsed.poisha, bill.expected, rule, residents)
      : null;
  const name = (id: string) => residents.find((r) => r.id === id)?.name ?? "";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    start(async () => {
      const result = await guardCall(
        () =>
          recordBill({
            householdId,
            billId: bill.id,
            amount,
            paidOn,
            forMonth,
            payer,
            reference,
          }),
        `${bill.name} recorded`,
      );
      if (!result.ok) setError(result.error);
      else router.push("/expenses/bills");
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="bill-amount">Amount paid (৳)</Label>
        <Input
          id="bill-amount"
          inputMode="decimal"
          className="h-14 text-2xl font-semibold"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
        {amount !== "" && !parsed.ok && <FormMessage error={parsed.error} />}
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm text-muted-foreground">
          Which month is it for?
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {forMonths.map((m) => (
            <label key={m} className={choice}>
              <input
                type="radio"
                name="for"
                className="sr-only"
                checked={forMonth === m}
                onChange={() => setForMonth(m)}
              />
              {monthLabel(m)}
            </label>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          Just a label: it counts in the month it's paid.
        </p>
      </fieldset>
      <div className="flex flex-col gap-2">
        <Label htmlFor="bill-paid-on">Date paid</Label>
        <Input
          id="bill-paid-on"
          type="date"
          max={today}
          value={paidOn}
          onChange={(e) => setPaidOn(e.target.value)}
          required
        />
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm text-muted-foreground">
          Who paid?
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {usesFund && (
            <label className={`${choice} col-span-2`}>
              <input
                type="radio"
                name="payer"
                className="sr-only"
                checked={payer === "fund"}
                onChange={() => setPayer("fund")}
              />
              The fund{managerName ? ` (${managerName} keeps it)` : ""}
            </label>
          )}
          {residents.map((r) => (
            <label key={r.id} className={choice}>
              <input
                type="radio"
                name="payer"
                className="sr-only"
                checked={payer === r.id}
                onChange={() => setPayer(r.id)}
              />
              {r.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-2">
        <Label htmlFor="bill-ref">Transaction number (optional)</Label>
        <Input
          id="bill-ref"
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          maxLength={100}
          autoComplete="off"
        />
      </div>

      {preview && (
        <section aria-label="Shares" className="rounded-lg border p-3 text-sm">
          {preview.needsAllocation ? (
            <p>
              This isn't the usual {formatTaka(bill.expected)}, so the fixed
              split doesn't fit. It will be saved and an admin will be asked to
              split it.
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {preview.shares.map((s) => (
                <li key={s.memberId} className="flex justify-between">
                  <span>{name(s.memberId)}</span>
                  <span className="tabular-nums">{formatTaka(s.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <FormMessage error={error} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Saving…" : `Record ${bill.name}`}
      </Button>
    </form>
  );
}
