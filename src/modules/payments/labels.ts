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
