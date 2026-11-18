import { formatTaka } from "@/domain/money";

type Row = {
  payer_type: "member" | "fund" | "unpaid";
  paid_by_member_id: string | null;
  allocation_method:
    | "equal"
    | "fixed_amount"
    | "percentage"
    | "meal_pool"
    | "period_equal";
};

export function payerLabel(e: Row, names: Map<string, string>): string {
  if (e.payer_type === "fund") return "Paid from the fund";
  if (e.payer_type === "unpaid") return "Not paid yet";
  return `Paid by ${names.get(e.paid_by_member_id ?? "") ?? "someone"}`;
}

export const SPLIT_LABEL: Record<Row["allocation_method"], string> = {
  meal_pool: "Shared by meals",
  period_equal: "Electricity, split equally",
  equal: "Split equally",
  percentage: "Split by percentage",
  fixed_amount: "Split by amount",
};

export const taka = formatTaka;
