"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { guardForm } from "@/lib/safe-action";
import { type VoidState, voidExpense } from "../actions";

const voidGuarded = guardForm<VoidState>(voidExpense, "Expense voided");

export function VoidForm({ expenseId }: { expenseId: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(voidGuarded, {});
  if (!open) {
    return (
      <Button
        type="button"
        variant="ghost"
        className="text-destructive"
        onClick={() => setOpen(true)}
      >
        Void this expense
      </Button>
    );
  }
  return (
    <form
      action={action}
      className="flex flex-col gap-3 rounded-xl border border-destructive/40 p-4"
    >
      <input type="hidden" name="expenseId" value={expenseId} />
      <p className="text-sm">
        Voiding keeps the record (crossed out, with your reason) but stops it
        counting. Everyone can see it.
      </p>
      <div className="flex flex-col gap-2">
        <Label htmlFor="reason">Why?</Label>
        <Input
          id="reason"
          name="reason"
          placeholder="e.g. entered twice"
          maxLength={200}
        />
      </div>
      <FormMessage error={state.error} />
      <div className="flex gap-2">
        <Button
          type="submit"
          variant="destructive"
          disabled={pending}
          className="flex-1"
        >
          {pending ? "Voiding…" : "Void it"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => setOpen(false)}
          className="flex-1"
        >
          Keep it
        </Button>
      </div>
    </form>
  );
}
