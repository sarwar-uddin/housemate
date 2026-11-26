"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatTaka, parseTaka } from "@/domain/money";
import { guardCall } from "@/lib/safe-action";
import { cn } from "@/lib/utils";
import { createExpense, updateExpense } from "../actions";
import type { Category, Resident } from "../queries";
import { DEFAULT_DESCRIPTION, type ExpenseKind } from "../schemas";
import { computeShares, type SplitInput } from "../shares";

type OtherMethod = "equal" | "percentage" | "fixed_amount" | "meal_pool";

export type ExpenseFormInitial = {
  kind: ExpenseKind;
  categoryId: string;
  description: string;
  amount: string;
  date: string;
  payer: string;
  method: OtherMethod;
  equalIds: string[];
  percents: Record<string, string>;
  amounts: Record<string, string>;
  reference: string;
  notes: string;
};

const KIND_LABEL: Record<ExpenseKind, string> = {
  groceries: "Groceries",
  electricity: "Electricity",
  other: "Something else",
};

const METHOD_LABEL: Record<OtherMethod, string> = {
  equal: "Equally",
  percentage: "By percentage",
  fixed_amount: "By amount",
  meal_pool: "By meals",
};

const choice =
  "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-3 text-center text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:checked]:font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring";

export function ExpenseForm({
  householdId,
  categories,
  residents,
  usesFund,
  managerName,
  today,
  initial,
  expenseId,
  shoppingItemIds = [],
}: {
  householdId: string;
  categories: Category[];
  residents: Resident[];
  usesFund: boolean;
  managerName: string | null;
  today: string;
  initial: ExpenseFormInitial;
  /** set when editing */
  expenseId?: string;
  /** to-buy list items this purchase covers */
  shoppingItemIds?: string[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [v, setV] = useState(initial);
  const set = <K extends keyof ExpenseFormInitial>(
    key: K,
    value: ExpenseFormInitial[K],
  ) => setV((old) => ({ ...old, [key]: value }));

  const poolCategories = categories.filter((c) => c.inMealPool);
  const otherCategories = categories.filter(
    (c) => c.kind === "other" || c.kind === "grocery",
  );
  const electricity = categories.find((c) => c.kind === "electricity");

  const chooseKind = (kind: ExpenseKind) => {
    const categoryId =
      kind === "groceries"
        ? (poolCategories[0]?.id ?? "")
        : kind === "electricity"
          ? (electricity?.id ?? "")
          : (otherCategories.find((c) => !c.inMealPool)?.id ??
            otherCategories[0]?.id ??
            "");
    setV((old) => ({ ...old, kind, categoryId, method: "equal" }));
  };

  const category = categories.find((c) => c.id === v.categoryId);
  const otherMethods: OtherMethod[] = ["equal", "percentage", "fixed_amount"];
  if (category?.inMealPool) otherMethods.push("meal_pool");

  const split: SplitInput =
    v.kind === "groceries"
      ? { method: "meal_pool" }
      : v.kind === "electricity"
        ? { method: "period_equal" }
        : v.method === "equal"
          ? { method: "equal", memberIds: v.equalIds }
          : v.method === "percentage"
            ? { method: "percentage", percents: v.percents }
            : v.method === "fixed_amount"
              ? { method: "fixed_amount", amounts: v.amounts }
              : { method: "meal_pool" };

  const amount = parseTaka(v.amount);
  // the same code the server uses to save, so the preview is exactly what gets saved
  const preview =
    amount.ok && amount.poisha > 0
      ? computeShares(amount.poisha, split, residents)
      : null;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(undefined);
    const payload = {
      householdId,
      kind: v.kind,
      categoryId: v.categoryId,
      description: v.description,
      amount: v.amount,
      date: v.date,
      payer: v.payer,
      split,
      reference: v.reference,
      notes: v.notes,
      shoppingItemIds,
    };
    startTransition(async () => {
      const result = await guardCall(
        () =>
          expenseId
            ? updateExpense(expenseId, payload)
            : createExpense(payload),
        expenseId ? "Changes saved" : "Expense saved",
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(
        expenseId ? `/expenses/${expenseId}` : `/expenses?m=${result.month}`,
      );
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      {!expenseId && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm text-muted-foreground">
            What kind of expense?
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(KIND_LABEL) as ExpenseKind[]).map((kind) => (
              <label key={kind} className={choice}>
                <input
                  type="radio"
                  name="kind"
                  className="sr-only"
                  checked={v.kind === kind}
                  onChange={() => chooseKind(kind)}
                />
                {KIND_LABEL[kind]}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="amount">Amount (৳)</Label>
        <Input
          id="amount"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          className="h-14 text-2xl font-semibold"
          value={v.amount}
          onChange={(e) => set("amount", e.target.value)}
          aria-invalid={v.amount !== "" && !amount.ok}
          required
        />
        {v.amount !== "" && !amount.ok && <FormMessage error={amount.error} />}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="description">What was it?</Label>
        <Input
          id="description"
          value={v.description}
          placeholder={DEFAULT_DESCRIPTION[v.kind] || "e.g. Dish soap, plumber"}
          onChange={(e) => set("description", e.target.value)}
          required={v.kind === "other"}
          maxLength={200}
        />
      </div>

      {(v.kind === "other" ||
        (v.kind === "groceries" && poolCategories.length > 1)) && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="category">Category</Label>
          <select
            id="category"
            className="h-11 rounded-lg border bg-background px-3 text-base"
            value={v.categoryId}
            onChange={(e) =>
              setV((old) => ({
                ...old,
                categoryId: e.target.value,
                method: "equal",
              }))
            }
          >
            {(v.kind === "groceries" ? poolCategories : otherCategories).map(
              (c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ),
            )}
          </select>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="date">Date</Label>
        <Input
          id="date"
          type="date"
          max={today}
          value={v.date}
          onChange={(e) => set("date", e.target.value)}
          required
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm text-muted-foreground">
          Who paid?
        </legend>
        <div className="grid grid-cols-2 gap-2">
          {usesFund && (
            <label className={cn(choice, "col-span-2")}>
              <input
                type="radio"
                name="payer"
                className="sr-only"
                checked={v.payer === "fund"}
                onChange={() => set("payer", "fund")}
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
                checked={v.payer === r.id}
                onChange={() => set("payer", r.id)}
              />
              {r.name}
            </label>
          ))}
        </div>
      </fieldset>

      {v.kind === "other" ? (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-sm text-muted-foreground">
            How is it shared?
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {otherMethods.map((m) => (
              <label key={m} className={choice}>
                <input
                  type="radio"
                  name="method"
                  className="sr-only"
                  checked={v.method === m}
                  onChange={() => set("method", m)}
                />
                {METHOD_LABEL[m]}
              </label>
            ))}
          </div>

          {v.method === "equal" && (
            <div className="flex flex-col gap-2">
              {residents.map((r) => (
                <label
                  key={r.id}
                  className="flex min-h-11 items-center gap-3 rounded-lg border px-3"
                >
                  <input
                    type="checkbox"
                    className="size-5 accent-[var(--primary)]"
                    checked={v.equalIds.includes(r.id)}
                    onChange={(e) =>
                      set(
                        "equalIds",
                        e.target.checked
                          ? [...v.equalIds, r.id]
                          : v.equalIds.filter((id) => id !== r.id),
                      )
                    }
                  />
                  {r.name}
                </label>
              ))}
            </div>
          )}

          {(v.method === "percentage" || v.method === "fixed_amount") &&
            residents.map((r) => {
              const key = v.method === "percentage" ? "percents" : "amounts";
              return (
                <div key={r.id} className="flex items-center gap-3">
                  <Label htmlFor={`share-${r.id}`} className="flex-1">
                    {r.name}
                    <span className="sr-only">'s share</span>
                  </Label>
                  <div className="flex items-center gap-1">
                    {v.method === "fixed_amount" && (
                      <span className="text-muted-foreground">৳</span>
                    )}
                    <Input
                      id={`share-${r.id}`}
                      inputMode="decimal"
                      className="w-28 text-right"
                      value={v[key][r.id] ?? ""}
                      placeholder="0"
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

          {v.method === "meal_pool" && (
            <p className="text-sm text-muted-foreground">
              Shared by everyone's meals at the end of the month.
            </p>
          )}
        </fieldset>
      ) : (
        <p className="rounded-lg bg-muted p-3 text-sm text-foreground">
          {v.kind === "groceries"
            ? "Groceries are shared by meals: at the end of the month, each person pays for the meals they and their guests ate."
            : "Electricity is shared equally: all of this month's recharges are added up and split between everyone at the end of the month."}
        </p>
      )}

      {preview && v.kind === "other" && v.method !== "meal_pool" && (
        <section aria-label="Shares" className="rounded-lg border p-3 text-sm">
          {preview.ok ? (
            <ul className="flex flex-col gap-1">
              {preview.shares.map((s) => (
                <li key={s.memberId} className="flex justify-between">
                  <span>
                    {residents.find((r) => r.id === s.memberId)?.name}
                  </span>
                  <span className="tabular-nums">{formatTaka(s.amount)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-destructive">{preview.error}</p>
          )}
        </section>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="reference">
          {v.kind === "electricity"
            ? "Token or transaction number (optional)"
            : "Transaction number (optional)"}
        </Label>
        <Input
          id="reference"
          value={v.reference}
          onChange={(e) => set("reference", e.target.value)}
          maxLength={100}
          autoComplete="off"
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="notes">Notes (optional)</Label>
        <textarea
          id="notes"
          rows={2}
          maxLength={500}
          className="rounded-lg border bg-background px-3 py-2 text-base"
          value={v.notes}
          onChange={(e) => set("notes", e.target.value)}
        />
      </div>

      <FormMessage error={error} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Saving…" : expenseId ? "Save changes" : "Save expense"}
      </Button>
    </form>
  );
}
