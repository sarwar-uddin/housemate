import { formatTaka } from "@/domain/money";
import type { PaymentRow } from "./queries";

export const METHOD_LABEL: Record<PaymentRow["method"], string> = {
  cash: "Cash",
  bkash: "bKash",
  nagad: "Nagad",
  bank: "Bank transfer",
  other: "Other",
};

export function paymentSentence(
  p: Pick<PaymentRow, "kind" | "from" | "to" | "amount">,
  names: Map<string, string>,
) {
  const n = (id: string | null) => names.get(id ?? "") ?? "someone";
  if (p.kind === "contribution")
    return `${n(p.from)} put ${formatTaka(p.amount)} into the fund`;
  if (p.kind === "fund_payout")
    return `The fund paid ${n(p.to)} ${formatTaka(p.amount)}`;
  return `${n(p.from)} paid ${n(p.to)} ${formatTaka(p.amount)}`;
}

/** Who decides this payment: the recipient, or for deposits the Manager or an admin. */
export function decidedBy(
  p: Pick<PaymentRow, "kind" | "to">,
  names: Map<string, string>,
  managerName: string | null,
) {
  if (p.kind === "contribution")
    return managerName ? `${managerName} (the Manager)` : "the Manager";
  return names.get(p.to ?? "") ?? "the recipient";
}

/** A payment's note in plain words: payback notes read "Undo: …". */
export function paymentNote(description: string | null): string | null {
  if (!description) return null;
  return description.replace(/^Reversal: /, "Undo: ");
}

/**
 * Whether undoing payment `p` counts straight away for this resident: the
 * payback goes the other way, and reverse_payment confirms it at once when
 * the person undoing it is the one who would confirm the payback.
 */
export function undoCountsAtOnce(
  p: Pick<PaymentRow, "kind" | "from">,
  me: { memberId: string; canRunFund: boolean },
) {
  // a payout is undone by a deposit back into the fund: the Manager confirms
  if (p.kind === "fund_payout") return me.canRunFund;
  // a deposit or a payment between residents comes back to whoever sent it
  return p.from === me.memberId;
}

/** Who confirms the payback when undoing payment `p`. */
export function undoConfirmer(
  p: Pick<PaymentRow, "kind" | "from">,
  names: Map<string, string>,
  managerName: string | null,
) {
  if (p.kind === "fund_payout")
    return managerName ? `${managerName} (the Manager)` : "the Manager";
  return names.get(p.from ?? "") ?? "the person who gets it back";
}
