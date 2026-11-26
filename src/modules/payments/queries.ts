import "server-only";
import { addMonths } from "@/domain/dates";
import { createClient } from "@/lib/supabase/server";

export type PaymentRow = {
  id: string;
  kind: "contribution" | "settlement" | "fund_payout";
  from: string | null;
  to: string | null;
  amount: number;
  paidOn: string;
  method: "cash" | "bkash" | "nagad" | "bank" | "other";
  reference: string | null;
  description: string | null;
  status: "pending" | "confirmed" | "rejected";
  rejectionReason: string | null;
  reversalOf: string | null;
  reversed: boolean;
  /** "confirmed" once the payback counts; "pending" while it waits. */
  undo: "pending" | "confirmed" | null;
  createdBy: string;
};

export async function getPayments(
  householdId: string,
  month: string,
): Promise<PaymentRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payments")
    .select(
      "id, kind, from_member_id, to_member_id, amount, paid_on, method, reference, description, status, rejection_reason, reversal_of_id, created_by, created_at",
    )
    .eq("household_id", householdId)
    .gte("paid_on", month)
    .lt("paid_on", addMonths(month, 1))
    .order("paid_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  // which payments have been reversed (the reversal may be in any month). A
  // rejected reversal doesn't count: the payment can be reversed again.
  const ids = data.map((p) => p.id);
  const reversals = ids.length
    ? await supabase
        .from("payments")
        .select("reversal_of_id, status")
        .in("reversal_of_id", ids)
        .neq("status", "rejected")
    : { data: [], error: null };
  if (reversals.error) throw reversals.error;
  const undo = new Map(
    (reversals.data ?? []).map((r) => [r.reversal_of_id, r.status]),
  );
  return data.map((p) => ({
    id: p.id,
    kind: p.kind,
    from: p.from_member_id,
    to: p.to_member_id,
    amount: p.amount,
    paidOn: p.paid_on,
    method: p.method,
    reference: p.reference,
    description: p.description,
    status: p.status,
    rejectionReason: p.rejection_reason,
    reversalOf: p.reversal_of_id,
    reversed: undo.has(p.id),
    undo: (undo.get(p.id) as "pending" | "confirmed" | undefined) ?? null,
    createdBy: p.created_by,
  }));
}

/** Payments anywhere in the household waiting for this person to decide. */
export async function getWaitingForMe(
  householdId: string,
  memberId: string,
  canDecideDeposits: boolean,
) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payments")
    .select("id, kind, to_member_id, paid_on")
    .eq("household_id", householdId)
    .eq("status", "pending");
  if (error) throw error;
  return data.filter((p) =>
    p.kind === "contribution" ? canDecideDeposits : p.to_member_id === memberId,
  );
}

export async function getDepositTargets(householdId: string, month: string) {
  const supabase = await createClient();
  const [current, previous, household] = await Promise.all([
    supabase
      .from("deposit_targets")
      .select(
        "member_id, amount, due_date, period:accounting_periods!inner(month)",
      )
      .eq("household_id", householdId)
      .eq("period.month", month),
    supabase
      .from("deposit_targets")
      .select("member_id, amount, period:accounting_periods!inner(month)")
      .eq("household_id", householdId)
      .eq("period.month", addMonths(month, -1)),
    supabase
      .from("households")
      .select("deposit_due_day, uses_fund")
      .eq("id", householdId)
      .single(),
  ]);
  for (const r of [current, previous, household]) if (r.error) throw r.error;
  return {
    targets: (current.data ?? []).map((t) => ({
      memberId: t.member_id,
      amount: t.amount,
    })),
    lastMonth: (previous.data ?? []).map((t) => ({
      memberId: t.member_id,
      amount: t.amount,
    })),
    dueDate: `${month.slice(0, 8)}${String(household.data?.deposit_due_day ?? 5).padStart(2, "0")}`,
    usesFund: household.data?.uses_fund ?? true,
  };
}
