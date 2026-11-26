"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { monthLabel } from "@/domain/dates";
import { guardCall } from "@/lib/safe-action";
import { cn } from "@/lib/utils";
import type { Category, Resident } from "@/modules/expenses/queries";
import { saveBill } from "../actions";

export type BillFormInitial = {
  billId: string | null;
  categoryId: string;
  name: string;
  expected: string;
  dueDay: string;
  active: boolean;
  method: "equal" | "percentage" | "fixed_amount";
  percents: Record<string, string>;
  amounts: Record<string, string>;
  notes: string;
};

const choice =
  "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-3 text-center text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:checked]:font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring";

export function BillForm({
  householdId,
  categories,
  residents,
  months,
  initial,
}: {
  householdId: string;
  categories: Category[];
  residents: Resident[];
  /** months the new split may start from: [this month, next month] */
  months: string[];
  initial: BillFormInitial;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [v, setV] = useState(initial);
  const [effectiveFrom, setEffectiveFrom] = useState(months[0] ?? "");
  const set = <K extends keyof BillFormInitial>(
    k: K,
    value: BillFormInitial[K],
  ) => setV((o) => ({ ...o, [k]: value }));
  const bills = categories.filter((c) => c.kind === "fixed");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(undefined);
    start(async () => {
      const result = await guardCall(
        () => saveBill({ ...v, householdId, effectiveFrom }),
        "Bill saved",
      );
      if (!result.ok) setError(result.error);
      else router.push("/expenses/bills");
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="bill-category">Bill</Label>
        <select
          id="bill-category"
          className="h-11 rounded-lg border bg-background px-3 text-base"
          value={v.categoryId}
          onChange={(e) => {
            const c = bills.find((b) => b.id === e.target.value);
            setV((o) => ({
              ...o,
              categoryId: e.target.value,
              name: o.name || c?.name || "",
            }));
          }}
        >
          {bills.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="bill-name">Name</Label>
        <Input
          id="bill-name"
          value={v.name}
          onChange={(e) => set("name", e.target.value)}
          maxLength={60}
          required
        />
      </div>
      <div className="flex gap-3">
        <div className="flex flex-1 flex-col gap-2">
          <Label htmlFor="bill-expected">Usual amount (৳)</Label>
          <Input
            id="bill-expected"
            inputMode="decimal"
            value={v.expected}
            onChange={(e) => set("expected", e.target.value)}
            required
          />
        </div>
        <div className="flex w-28 flex-col gap-2">
          <Label htmlFor="bill-due">Due day</Label>
          <Input
            id="bill-due"
            inputMode="numeric"
            value={v.dueDay}
            onChange={(e) => set("dueDay", e.target.value)}
            required
          />
        </div>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm text-muted-foreground">
          How is it split?
        </legend>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ["fixed_amount", "By amount"],
              ["percentage", "By percentage"],
              ["equal", "Equally"],
            ] as const
          ).map(([m, label]) => (
            <label key={m} className={choice}>
              <input
                type="radio"
                name="method"
                className="sr-only"
                checked={v.method === m}
                onChange={() => set("method", m)}
              />
              {label}
            </label>
          ))}
        </div>
        {v.method !== "equal" &&
          residents.map((r) => {
            const key = v.method === "percentage" ? "percents" : "amounts";
            return (
              <div key={r.id} className="flex items-center gap-3">
                <Label htmlFor={`bill-share-${r.id}`} className="flex-1">
                  {r.name}
                  <span className="sr-only">'s share</span>
                </Label>
                <div className="flex items-center gap-1">
                  {v.method === "fixed_amount" && (
                    <span className="text-muted-foreground">৳</span>
                  )}
                  <Input
                    id={`bill-share-${r.id}`}
                    inputMode="decimal"
                    className="w-28 text-right"
                    placeholder="0"
                    value={v[key][r.id] ?? ""}
                    onChange={(e) =>
                      set(key, { ...v[key], [r.id]: e.target.value })
                    }
                  />
                  {v.method === "percentage" && (
                    <span className="text-muted-foreground">%</span>
                  )}
                </div>
              </div>
            );
          })}
        {v.method === "fixed_amount" && (
          <p className="text-sm text-muted-foreground">
            If a month's bill comes in at a different amount, an admin will be
            asked to split that month by hand.
          </p>
        )}
      </fieldset>

      {initial.billId && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm text-muted-foreground">
            Use this split from
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {months.map((m) => (
              <label key={m} className={choice}>
                <input
                  type="radio"
                  name="from"
                  className="sr-only"
                  checked={effectiveFrom === m}
                  onChange={() => setEffectiveFrom(m)}
                />
                {monthLabel(m)}
              </label>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Months already recorded keep the split they had.
          </p>
        </fieldset>
      )}

      <label
        className={cn(
          "flex min-h-11 items-center gap-3 rounded-lg border px-3",
        )}
      >
        <input
          type="checkbox"
          className="size-5 accent-[var(--primary)]"
          checked={v.active}
          onChange={(e) => set("active", e.target.checked)}
        />
        Active (uncheck when there is no such bill, e.g. no maid)
      </label>

      <FormMessage error={error} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Saving…" : "Save bill"}
      </Button>
    </form>
  );
}
