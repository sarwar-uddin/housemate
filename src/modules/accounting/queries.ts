import "server-only";
import type {
  ExpenseInput,
  Issue,
  Mode,
  OpeningBalance,
  PaymentInput,
  PeriodInputs,
  PeriodMember,
  PeriodStatement,
} from "@/domain/accounting";
import { carryForward, computeStatement } from "@/domain/accounting";
import { addMonths, monthLabel, monthOf, todayInDhaka } from "@/domain/dates";
import { createClient } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;

export type RecordDetail = {
  kind: "expense" | "payment";
  date: string;
  note: string | null;
};

export type MonthResult =
  | {
      ok: true;
      statement: PeriodStatement;
      issues: Issue[];
      /** an earlier month isn't finalized, so the opening balances are live estimates */
      openingIsEstimate: boolean;
      expenseNames: Map<string, string>;
      paymentNames: Map<string, string>;
      /** when each expense/payment happened, and its note: tells same-named lines apart */
      details: Map<string, RecordDetail>;
      memberNames: Map<string, string>;
    }
  | { ok: false; issues: Issue[]; memberNames: Map<string, string> };

/** How far back we'll recompute unfinalized months to find an opening balance. */
const MAX_CHAIN = 24;

async function household(db: Db, householdId: string) {
  const [members, household, starting, firstPeriod] = await Promise.all([
    db
      .from("household_members")
      .select("id, display_name, sort_order, status")
      .eq("household_id", householdId)
      .neq("status", "invited")
      .order("sort_order"),
    db.from("households").select("created_at").eq("id", householdId).single(),
    db
      .from("starting_balances")
      .select("member_id, amount")
      .eq("household_id", householdId),
    db
      .from("accounting_periods")
      .select("month")
      .eq("household_id", householdId)
      .order("month")
      .limit(1)
      .maybeSingle(),
  ]);
  for (const r of [members, household, starting, firstPeriod])
    if (r.error) throw r.error;
  return {
    members: members.data ?? [],
    startedOn: todayInDhaka(new Date(household.data?.created_at ?? Date.now())),
    starting: starting.data ?? [],
    firstMonth: firstPeriod.data?.month ?? null,
  };
}

async function monthData(db: Db, householdId: string, month: string) {
  const next = addMonths(month, 1);
  // The period (and its change counter) is read FIRST: anything that changes
  // after this bumps the revision, so finalizing with stale numbers is refused.
  const period = await db
    .from("accounting_periods")
    .select("id, status, revision, period_members(member_id, weight)")
    .eq("household_id", householdId)
    .eq("month", month)
    .maybeSingle();
  if (period.error) throw period.error;
  const [expenses, meals, payments, snapshot] = await Promise.all([
    db
      .from("expenses")
      .select(
        "id, description, expense_date, amount, payer_type, paid_by_member_id, allocation_method, needs_allocation, voided_at, category:expense_categories(kind), allocations:expense_allocations(member_id, amount)",
      )
      .eq("household_id", householdId)
      .gte("expense_date", month)
      .lt("expense_date", next),
    db
      .from("meal_entries")
      .select("member_id, meal_date, personal, guests")
      .eq("household_id", householdId)
      .gte("meal_date", month)
      .lt("meal_date", next),
    db
      .from("payments")
      .select(
        "id, kind, from_member_id, to_member_id, amount, status, description, paid_on",
      )
      .eq("household_id", householdId)
      .gte("paid_on", month)
      .lt("paid_on", next),
    period.data?.status === "finalized"
      ? db
          .from("period_statements")
          .select(
            "fund_cash_closing, lines:period_statement_lines(member_id, closing), origins:balance_origins(member_id, origin_month, amount)",
          )
          .eq("period_id", period.data.id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  for (const r of [expenses, meals, payments, snapshot])
    if (r.error) throw r.error;
  return {
    period: period.data,
    expenses: expenses.data ?? [],
    meals: meals.data ?? [],
    payments: payments.data ?? [],
    snapshot: snapshot.data,
  };
}

export type MonthEntry = {
  month: string;
  finalized: boolean;
  /** the period's change counter when it was read (for finalizing safely) */
  revision: number;
  inputs: PeriodInputs;
  result: MonthResult;
};

/**
 * Computes every month's statement from the household's first month up to
 * `upTo`, carrying balances forward (the first month opens with the admin's
 * starting balances). Stops at the first month that can't be computed: later
 * months depend on it. Finalized snapshots will short-cut this in slice 12.
 */
export async function loadHistory(
  householdId: string,
  upTo: string,
  mode: Mode = "provisional",
): Promise<MonthEntry[]> {
  const db = await createClient();
  const base = await household(db, householdId);
  const memberNames = new Map(base.members.map((m) => [m.id, m.display_name]));
  const today = todayInDhaka();
  const startMonth = monthOf(base.startedOn);
  const firstMonth =
    base.firstMonth && base.firstMonth < startMonth
      ? base.firstMonth
      : startMonth;
  if (upTo < firstMonth) return [];

  const months: string[] = [];
  for (
    let m = upTo;
    m >= firstMonth && months.length < MAX_CHAIN;
    m = addMonths(m, -1)
  )
    months.unshift(m);

  let opening: OpeningBalance[] = base.starting.map((s) => ({
    memberId: s.member_id,
    amount: s.amount,
  }));
  let fundCashOpening = base.starting.reduce((t, s) => t + s.amount, 0);
  let openingIsEstimate = false;
  const out: MonthEntry[] = [];

  for (const m of months) {
    const data = await monthData(db, householdId, m);
    const snapshot = new Map(
      (data.period?.period_members ?? []).map((pm) => [
        pm.member_id,
        pm.weight,
      ]),
    );
    const members: PeriodMember[] = base.members.map((mem) => ({
      id: mem.id,
      name: mem.display_name,
      sortOrder: mem.sort_order,
      participates: data.period
        ? snapshot.has(mem.id)
        : mem.status === "active",
      weight: snapshot.get(mem.id) ?? 1,
    }));
    const expenses: ExpenseInput[] = data.expenses.map((e) => ({
      id: e.id,
      description: e.description,
      categoryKind: e.category?.kind ?? "other",
      method: e.allocation_method,
      amount: e.amount,
      payer:
        e.payer_type === "member"
          ? { type: "member", memberId: e.paid_by_member_id as string }
          : e.payer_type === "fund"
            ? { type: "fund" }
            : { type: "unpaid" },
      allocations: e.allocations.map((a) => ({
        memberId: a.member_id,
        amount: a.amount,
      })),
      needsAllocation: e.needs_allocation,
      voided: Boolean(e.voided_at),
    }));
    const payments: PaymentInput[] = data.payments.map((p) => ({
      id: p.id,
      kind: p.kind,
      from: p.from_member_id,
      to: p.to_member_id,
      amount: p.amount,
      status: p.status,
    }));
    const inputs: PeriodInputs = {
      month: m,
      members,
      opening,
      fundCashOpening,
      expenses,
      meals: data.meals.map((x) => ({
        memberId: x.member_id,
        date: x.meal_date,
        personal: x.personal,
        guests: x.guests,
      })),
      payments,
      asOf: today,
      startedOn: base.startedOn,
    };
    const finalized = data.period?.status === "finalized";
    const result = computeStatement(inputs, m === upTo ? mode : "provisional");
    if (!result.ok) {
      out.push({
        month: m,
        finalized,
        revision: data.period?.revision ?? 0,
        inputs,
        result: {
          ok: false,
          memberNames,
          issues:
            m === upTo
              ? result.issues
              : [
                  {
                    code: "OPENING_IMBALANCE",
                    severity: "error",
                    message: `An earlier month (${m.slice(0, 7)}) has problems that must be fixed first: ${result.issues[0]?.message ?? ""}`,
                  },
                ],
        },
      });
      break;
    }
    // A finalized month's saved snapshot is the record. If recomputing gives
    // different balances (e.g. after an engine change), say so, and carry the
    // snapshot forward, not the recomputation.
    const snap = data.snapshot;
    const issues = [...result.issues];
    if (finalized && snap) {
      const saved = new Map(snap.lines.map((l) => [l.member_id, l.closing]));
      const differs = result.statement.lines.some(
        (l) => (saved.get(l.memberId) ?? 0) !== l.closing,
      );
      if (differs) {
        issues.push({
          code: "SNAPSHOT_DIFFERS",
          severity: "warning",
          message: `${monthLabel(m)} was finalized with different balances than the records give today. The finalized balances are used.`,
        });
      }
    }
    out.push({
      month: m,
      finalized,
      revision: data.period?.revision ?? 0,
      inputs,
      result: {
        ok: true,
        statement: result.statement,
        issues,
        openingIsEstimate,
        memberNames,
        expenseNames: new Map(data.expenses.map((e) => [e.id, e.description])),
        details: new Map<string, RecordDetail>([
          ...data.expenses.map(
            (e) =>
              [
                e.id,
                { kind: "expense", date: e.expense_date, note: null },
              ] as const,
          ),
          ...data.payments.map(
            (p) =>
              [
                p.id,
                { kind: "payment", date: p.paid_on, note: p.description },
              ] as const,
          ),
        ]),
        paymentNames: new Map(
          data.payments.map((p) => [
            p.id,
            p.kind === "contribution"
              ? "Deposit into the fund"
              : p.kind === "fund_payout"
                ? "Payout from the fund"
                : `Payment ${memberNames.get(p.from_member_id ?? "") ?? ""} → ${memberNames.get(p.to_member_id ?? "") ?? ""}`,
          ]),
        ),
      },
    });
    if (!finalized) openingIsEstimate = true;
    if (finalized && snap) {
      opening = snap.lines.map((l) => ({
        memberId: l.member_id,
        amount: l.closing,
        origins: snap.origins
          .filter((o) => o.member_id === l.member_id)
          .map((o) => ({ month: o.origin_month, amount: o.amount })),
      }));
      fundCashOpening = snap.fund_cash_closing;
    } else {
      ({ opening, fundCashOpening } = carryForward(result.statement));
    }
  }
  return out;
}

/** One month's statement (see loadHistory). */
export async function loadMonth(
  householdId: string,
  month: string,
  mode: Mode = "provisional",
): Promise<MonthResult> {
  const history = await loadHistory(householdId, month, mode);
  const last = history.at(-1);
  if (last?.month === month) return last.result;
  if (last && !last.result.ok) return last.result;
  const db = await createClient();
  const { members } = await household(db, householdId);
  return {
    ok: false,
    memberNames: new Map(members.map((m) => [m.id, m.display_name])),
    issues: [
      {
        code: "NO_PARTICIPANTS",
        severity: "error",
        message: "The household hadn't started yet.",
      },
    ],
  };
}

/** open / review / finalized ("open" when the month has no records yet) */
export async function getPeriodStatus(householdId: string, month: string) {
  const db = await createClient();
  const { data, error } = await db
    .from("accounting_periods")
    .select("status")
    .eq("household_id", householdId)
    .eq("month", month)
    .maybeSingle();
  if (error) throw error;
  return data?.status ?? "open";
}
