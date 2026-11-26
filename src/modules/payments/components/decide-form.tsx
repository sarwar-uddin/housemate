"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/page";
import { useBusyLabel } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { guardForm } from "@/lib/safe-action";
import { type DecideState, decidePayment, reversePayment } from "../actions";

const decide = guardForm<DecideState>(decidePayment, (form) =>
  form.get("decision") === "confirm" ? "Confirmed" : "Rejected",
);

export function DecideForm({ paymentId }: { paymentId: string }) {
  const [state, action, pending] = useActionState(decide, {});
  const [rejecting, setRejecting] = useState(false);
  const confirmLabel = useBusyLabel(pending, "Confirm received", "Confirming…");
  const rejectLabel = useBusyLabel(pending, "Reject it", "Rejecting…");
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="paymentId" value={paymentId} />
      {rejecting && (
        // no `required`: an empty reason gets our own message below, not a
        // browser bubble that is easy to miss inside the Android app
        <Input
          name="reason"
          aria-label="Why are you rejecting it?"
          placeholder="e.g. not received yet"
          maxLength={200}
        />
      )}
      <div className="flex gap-2">
        {!rejecting && (
          <Button
            type="submit"
            name="decision"
            value="confirm"
            disabled={pending}
            aria-busy={pending}
            className="flex-1"
          >
            {confirmLabel}
          </Button>
        )}
        {rejecting ? (
          <>
            <Button
              type="submit"
              name="decision"
              value="reject"
              variant="destructive"
              disabled={pending}
              aria-busy={pending}
              className="flex-1"
            >
              {rejectLabel}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRejecting(false)}
              className="flex-1"
            >
              Back
            </Button>
          </>
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={() => setRejecting(true)}
            className="flex-1"
          >
            Not received
          </Button>
        )}
      </div>
      <FormMessage error={state.error} />
    </form>
  );
}

const undo = guardForm<DecideState>(reversePayment, "Payment undone");

/**
 * Undo a confirmed payment: the same amount goes back the other way.
 * `countsAtOnce` is true when the person undoing it is the one who would
 * have to confirm the payback (see reverse_payment), so it needs no confirming.
 */
export function ReverseForm({
  paymentId,
  countsAtOnce,
  confirmer,
}: {
  paymentId: string;
  countsAtOnce: boolean;
  confirmer: string;
}) {
  const [state, action, pending] = useActionState(undo, {});
  const [open, setOpen] = useState(false);
  const label = useBusyLabel(pending, "Undo it", "Undoing…");
  if (!open) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="self-start text-muted-foreground"
        onClick={() => setOpen(true)}
      >
        Undo this payment
      </Button>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="paymentId" value={paymentId} />
      <p className="text-sm text-muted-foreground">
        A confirmed payment can't be deleted. Undoing it records the same amount
        going back the other way, and the original stays on the list marked
        "undone".{" "}
        {countsAtOnce
          ? "It counts straight away."
          : `It counts once ${confirmer} confirms it.`}
      </p>
      <Input
        name="reason"
        aria-label="Why undo it?"
        placeholder="e.g. wrong date"
        maxLength={200}
      />
      <div className="flex gap-2">
        <Button
          type="submit"
          variant="destructive"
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
          Keep it
        </Button>
      </div>
      <FormMessage error={state.error} />
    </form>
  );
}
