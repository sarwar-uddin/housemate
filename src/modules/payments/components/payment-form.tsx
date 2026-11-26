"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { guardCall } from "@/lib/safe-action";
import { recordPayment } from "../actions";
import { METHOD_LABEL } from "../labels";

export type Kind = "contribution" | "paid" | "received" | "fund_payout";
const choice =
  "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-3 text-center text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:checked]:font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring";

export function PaymentForm({
  householdId,
  me,
  residents,
  usesFund,
  canRunFund,
  today,
  initial,
}: {
  householdId: string;
  me: string;
  residents: { id: string; name: string }[];
  usesFund: boolean;
  /** Manager or admin: may record deposits for others and payouts */
  canRunFund: boolean;
  today: string;
  /** pre-filled from a settle-up suggestion */
  initial?: { kind?: Kind; person?: string; amount?: string };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const others = residents.filter((r) => r.id !== me);
  const startKind: Kind = initial?.kind ?? (usesFund ? "contribution" : "paid");
  const [kind, setKind] = useState<Kind>(startKind);
  const [person, setPerson] = useState(
    initial?.person ??
      (startKind === "contribution" ? me : (others[0]?.id ?? "")),
  );
  const [amount, setAmount] = useState(initial?.amount ?? "");
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState<keyof typeof METHOD_LABEL>("cash");
  const [reference, setReference] = useState("");
  const [description, setDescription] = useState("");

  const kinds: [Kind, string][] = [
    ...(usesFund
      ? ([["contribution", "Into the fund"]] as [Kind, string][])
      : []),
    ["paid", "I paid someone"],
    ["received", "Someone paid me"],
    ...(usesFund && canRunFund
      ? ([["fund_payout", "Fund paid someone"]] as [Kind, string][])
      : []),
  ];
  const pickKind = (k: Kind) => {
    setKind(k);
    setPerson(k === "contribution" ? me : (others[0]?.id ?? ""));
  };
  const people =
    kind === "contribution"
      ? canRunFund
        ? residents
        : residents.filter((r) => r.id === me)
      : kind === "fund_payout"
        ? residents
        : others;
  const personLabel =
    kind === "contribution"
      ? "Who put the money in?"
      : kind === "paid"
        ? "Who did you pay?"
        : kind === "received"
          ? "Who paid you?"
          : "Who did the fund pay?";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    const [dbKind, from, to] =
      kind === "contribution"
        ? (["contribution", person, null] as const)
        : kind === "fund_payout"
          ? (["fund_payout", null, person] as const)
          : kind === "paid"
            ? (["settlement", me, person] as const)
            : (["settlement", person, me] as const);
    start(async () => {
      const result = await guardCall(
        () =>
          recordPayment({
            householdId,
            kind: dbKind,
            from,
            to,
            amount,
            paidOn,
            method,
            reference,
            description,
          }),
        "Payment recorded",
      );
      if (!result.ok) setError(result.error);
      else router.push("/money/payments");
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm text-muted-foreground">
          What kind of payment?
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {kinds.map(([k, label]) => (
            <label key={k} className={choice}>
              <input
                type="radio"
                name="kind"
                className="sr-only"
                checked={kind === k}
                onChange={() => pickKind(k)}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      {people.length > 1 || kind !== "contribution" ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm text-muted-foreground">
            {personLabel}
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {people.map((r) => (
              <label key={r.id} className={choice}>
                <input
                  type="radio"
                  name="person"
                  className="sr-only"
                  checked={person === r.id}
                  onChange={() => setPerson(r.id)}
                />
                {r.id === me ? `${r.name} (you)` : r.name}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor="pay-amount">Amount (৳)</Label>
        <Input
          id="pay-amount"
          inputMode="decimal"
          className="h-14 text-2xl font-semibold"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="pay-method">How?</Label>
        <select
          id="pay-method"
          className="h-11 rounded-lg border bg-background px-3 text-base"
          value={method}
          onChange={(e) => setMethod(e.target.value as typeof method)}
        >
          {Object.entries(METHOD_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {method !== "cash" && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="pay-ref">Transaction ID (optional)</Label>
          <Input
            id="pay-ref"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            maxLength={100}
            autoComplete="off"
          />
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor="pay-date">Date</Label>
        <Input
          id="pay-date"
          type="date"
          max={today}
          value={paidOn}
          onChange={(e) => setPaidOn(e.target.value)}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="pay-note">Note (optional)</Label>
        <Input
          id="pay-note"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={200}
        />
      </div>
      <p className="text-sm text-muted-foreground">
        It counts once{" "}
        {kind === "contribution" ? "the Manager" : "the person who received it"}{" "}
        confirms it.
      </p>
      <FormMessage error={error} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Saving…" : "Record payment"}
      </Button>
    </form>
  );
}
