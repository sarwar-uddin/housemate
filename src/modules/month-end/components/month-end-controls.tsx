"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormMessage } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { guardCall } from "@/lib/safe-action";
import {
  fillMissingMeals,
  finalizeMonth,
  reopenMonth,
  setReview,
} from "../actions";

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const run = (
    fn: () => Promise<{ ok: true } | { ok: false; error: string }>,
  ) => {
    setError(undefined);
    start(async () => {
      const result = await guardCall(fn, "Done");
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  };
  return { pending, error, run };
}

export function ReviewButton({
  householdId,
  month,
  review,
  label,
}: {
  householdId: string;
  month: string;
  review: boolean;
  label: string;
}) {
  const { pending, error, run } = useAction();
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant={review ? "default" : "outline"}
        disabled={pending}
        onClick={() => run(() => setReview(householdId, month, review))}
      >
        {pending ? "Working…" : label}
      </Button>
      <FormMessage error={error} />
    </div>
  );
}

export function FillMissingButton({
  householdId,
  memberId,
  month,
  name,
}: {
  householdId: string;
  memberId: string;
  month: string;
  name: string;
}) {
  const { pending, error, run } = useAction();
  return (
    <div className="flex flex-col gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() =>
          run(() => fillMissingMeals(householdId, memberId, month))
        }
      >
        Mark {name}'s remaining days as no meals
      </Button>
      <FormMessage error={error} />
    </div>
  );
}

export function FinalizeButton({
  householdId,
  month,
  label,
}: {
  householdId: string;
  month: string;
  label: string;
}) {
  const { pending, error, run } = useAction();
  const [sure, setSure] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      {sure ? (
        <>
          <p className="text-sm">
            This saves everyone's balances for good and locks the month. It can
            only be undone by reopening it.
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              size="lg"
              className="flex-1"
              disabled={pending}
              onClick={() => run(() => finalizeMonth(householdId, month))}
            >
              {pending ? "Finalizing…" : `Yes, finalize ${label}`}
            </Button>
            <Button
              type="button"
              size="lg"
              variant="outline"
              className="flex-1"
              onClick={() => setSure(false)}
            >
              Not yet
            </Button>
          </div>
        </>
      ) : (
        <Button type="button" size="lg" onClick={() => setSure(true)}>
          Finalize {label}
        </Button>
      )}
      <FormMessage error={error} />
    </div>
  );
}

export function ReopenForm({
  householdId,
  month,
}: {
  householdId: string;
  month: string;
}) {
  const { pending, error, run } = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open) {
    return (
      <Button
        type="button"
        variant="ghost"
        className="text-destructive"
        onClick={() => setOpen(true)}
      >
        Reopen this month
      </Button>
    );
  }
  return (
    <form
      className="flex flex-col gap-2 rounded-xl border border-destructive/40 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => reopenMonth(householdId, month, reason));
      }}
    >
      <p className="text-sm">
        Reopening lets records be fixed. The finalized numbers are kept in the
        activity log.
      </p>
      <Input
        aria-label="Why reopen it?"
        placeholder="e.g. a deposit was missing"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={200}
        required
      />
      <Button type="submit" variant="destructive" disabled={pending}>
        {pending ? "Reopening…" : "Reopen"}
      </Button>
      <FormMessage error={error} />
    </form>
  );
}
