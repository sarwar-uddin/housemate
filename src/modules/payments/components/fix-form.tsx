"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/page";
import { useBusyLabel } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { guardCall } from "@/lib/safe-action";
import { fixPayment } from "../actions";
import { METHOD_LABEL } from "../labels";
import type { PaymentRow } from "../queries";

const takaInput = (poisha: number) =>
  (poisha / 100).toFixed(poisha % 100 === 0 ? 0 : 2);

/**
 * Fix a payment's date, amount or details.
 * - "edit": the payment is still waiting, so it is simply changed.
 * - "correct": it is confirmed, so it is undone and recorded again correctly,
 *   in one step. `confirmer` is who confirms the corrected payment.
 */
export function FixPaymentForm({
  payment,
  mode,
  today,
  confirmer,
}: {
  payment: Pick<
    PaymentRow,
    "id" | "amount" | "paidOn" | "method" | "reference" | "description"
  >;
  mode: "edit" | "correct";
  today: string;
  confirmer: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [amount, setAmount] = useState(takaInput(payment.amount));
  const [paidOn, setPaidOn] = useState(payment.paidOn);
  const [method, setMethod] = useState(payment.method);
  const [reference, setReference] = useState(payment.reference ?? "");
  const [description, setDescription] = useState(payment.description ?? "");
  const label = useBusyLabel(pending, "Save the fix");
  const id = (field: string) => `fix-${payment.id}-${field}`;

  if (!open) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="self-start text-muted-foreground"
        onClick={() => setOpen(true)}
      >
        {mode === "edit" ? "Edit" : "Fix date or amount"}
      </Button>
    );
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    start(async () => {
      const result = await guardCall(
        () =>
          fixPayment(
            {
              paymentId: payment.id,
              amount,
              paidOn,
              method,
              reference,
              description,
            },
            mode,
          ),
        mode === "edit" ? "Payment changed" : "Payment fixed",
      );
      if (!result.ok) setError(result.error);
      else {
        setOpen(false);
        router.refresh();
      }
    });
  };

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-3 rounded-lg border p-3"
    >
      <p className="text-sm text-muted-foreground">
        {mode === "edit"
          ? "It hasn't been confirmed yet, so you can simply change it."
          : `A confirmed payment can't be changed, so this undoes it and records it again with your fix, in one step. The fixed one counts once ${confirmer} confirms it.`}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor={id("date")}>Date</Label>
          <Input
            id={id("date")}
            type="date"
            max={today}
            value={paidOn}
            onChange={(e) => setPaidOn(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={id("amount")}>Amount (৳)</Label>
          <Input
            id={id("amount")}
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={id("method")}>How?</Label>
        <select
          id={id("method")}
          className="h-11 rounded-lg border bg-background px-3 text-base"
          value={method}
          onChange={(e) => setMethod(e.target.value as typeof method)}
        >
          {Object.entries(METHOD_LABEL).map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
      </div>
      {method !== "cash" && (
        <div className="flex flex-col gap-1">
          <Label htmlFor={id("ref")}>Transaction ID (optional)</Label>
          <Input
            id={id("ref")}
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            maxLength={100}
            autoComplete="off"
          />
        </div>
      )}
      <div className="flex flex-col gap-1">
        <Label htmlFor={id("note")}>Note (optional)</Label>
        <Input
          id={id("note")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={200}
        />
      </div>
      <div className="flex gap-2">
        <Button
          type="submit"
          size="sm"
          disabled={pending}
          aria-busy={pending}
          className="flex-1"
        >
          {label}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpen(false)}
          className="flex-1"
        >
          Cancel
        </Button>
      </div>
      <FormMessage error={error} />
    </form>
  );
}
