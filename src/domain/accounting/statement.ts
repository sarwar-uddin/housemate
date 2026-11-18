import { allocate } from "../allocate";
import { daysInMonth } from "../dates";
import { missingDays, unitsOf } from "../meals";
import { assertPoisha, formatTaka } from "../money";
import { ageBalance, previousMonth } from "./aging";
import type {
  Entry,
  ExpenseInput,
  Issue,
  IssueCode,
  MemberId,
  Mode,
  Origin,
  PaymentInput,
  PeriodInputs,
  PeriodStatement,
  StatementLine,
  StatementResult,
} from "./types";

/** Stored with every finalized statement, so we always know which rules made it. */
export const ENGINE_VERSION = "1";

/** Thrown when the engine's own arithmetic doesn't reconcile: a bug, never bad data. */
export class EngineInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EngineInvariantError";
  }
}

const sum = (values: Iterable<number>) => {
  let total = 0;
  for (const v of values) total += v;
  assertPoisha(total, "total");
  return total;
};

/**
 * Computes one month's statement (docs/02-accounting-model.md §5–§7).
 *
 * "final": every problem is an error and no statement is produced until it's fixed.
 * "provisional": the live view during the month. Problems that only matter at
 * month end become warnings, and an expense that can't be shared yet is set
 * aside entirely (its cost AND its payer's credit), so the numbers that are shown
 * still reconcile exactly.
 */
export function computeStatement(
  inputs: PeriodInputs,
  mode: Mode,
): StatementResult {
  const issues: Issue[] = [];
  const error = (
    code: IssueCode,
    message: string,
    extra: Partial<Issue> = {},
  ) => issues.push({ code, severity: "error", message, ...extra });
  const monthEnd = (
    code: IssueCode,
    message: string,
    extra: Partial<Issue> = {},
  ) =>
    issues.push({
      code,
      severity: mode === "final" ? "error" : "warning",
      message,
      ...extra,
    });

  const { month } = inputs;
  const members = [...inputs.members].sort((a, b) => a.sortOrder - b.sortOrder);
  const byId = new Map(members.map((m) => [m.id, m]));
  const name = (id: MemberId) => byId.get(id)?.name ?? "Someone";
  const checkMember = (id: MemberId, context: Partial<Issue>) => {
    if (byId.has(id)) return true;
    error(
      "UNKNOWN_MEMBER",
      "A record refers to someone who isn't in this month",
      context,
    );
    return false;
  };

  // ── Opening balances ──────────────────────────────────────────────────────
  assertPoisha(inputs.fundCashOpening, "fund cash");
  const opening = new Map<MemberId, number>();
  const openingOrigins = new Map<MemberId, Origin[]>();
  for (const o of inputs.opening) {
    assertPoisha(o.amount, "opening balance");
    if (!checkMember(o.memberId, { memberId: o.memberId })) continue;
    opening.set(o.memberId, (opening.get(o.memberId) ?? 0) + o.amount);
    const origins =
      o.origins ??
      (o.amount === 0
        ? []
        : [{ month: previousMonth(month), amount: o.amount }]);
    const mixed =
      origins.some((x) => x.amount > 0) && origins.some((x) => x.amount < 0);
    if (sum(origins.map((x) => x.amount)) !== o.amount || mixed) {
      error(
        "OPENING_IMBALANCE",
        `${name(o.memberId)}'s opening balance history doesn't add up`,
        {
          memberId: o.memberId,
        },
      );
    }
    openingOrigins.set(o.memberId, origins);
  }
  const openingTotal = sum(opening.values());
  if (openingTotal !== inputs.fundCashOpening) {
    error(
      "OPENING_IMBALANCE",
      `Opening balances add up to ${formatTaka(openingTotal)} but the fund holds ${formatTaka(
        inputs.fundCashOpening,
      )}. They must match: every taka someone is owed has to be somewhere.`,
    );
  }

  // ── Expenses ──────────────────────────────────────────────────────────────
  const live = inputs.expenses.filter((e) => !e.voided);
  const setAside = new Set<string>();
  for (const e of live) {
    assertPoisha(e.amount, "expense amount");
    if (e.amount <= 0)
      throw new RangeError(`Expense ${e.id} has a non-positive amount`);
    const ctx = { expenseId: e.id };
    if (e.payer.type === "member") checkMember(e.payer.memberId, ctx);

    if (e.method === "meal_pool" || e.method === "period_equal") {
      if (e.allocations.length > 0) {
        error(
          "ALLOCATION_MISMATCH",
          `"${e.description}" is shared at month end, so it can't have its own shares`,
          ctx,
        );
      }
    } else if (e.needsAllocation) {
      monthEnd(
        "NEEDS_ALLOCATION",
        `"${e.description}" came to a different amount than expected. An admin needs to re-split it.`,
        ctx,
      );
      setAside.add(e.id);
    } else {
      const ids = e.allocations.map((a) => a.memberId);
      for (const a of e.allocations) {
        assertPoisha(a.amount, "share");
        checkMember(a.memberId, ctx);
      }
      const total = sum(e.allocations.map((a) => a.amount));
      if (
        e.allocations.length === 0 ||
        new Set(ids).size !== ids.length ||
        e.allocations.some((a) => a.amount < 0) ||
        total !== e.amount
      ) {
        error(
          "ALLOCATION_MISMATCH",
          `The shares of "${e.description}" don't add up to ${formatTaka(e.amount)}`,
          ctx,
        );
      }
    }

    if (e.payer.type === "unpaid") {
      monthEnd(
        "UNPAID_EXPENSE",
        `"${e.description}" isn't marked as paid yet. Record who paid it before the month is closed.`,
        ctx,
      );
    }
  }

  // ── Meals ─────────────────────────────────────────────────────────────────
  const days = daysInMonth(month);
  const daySet = new Set(days);
  const units = new Map<MemberId, number>(members.map((m) => [m.id, 0]));
  const recorded = new Map<MemberId, Set<string>>(
    members.map((m) => [m.id, new Set()]),
  );
  for (const meal of inputs.meals) {
    const ctx = { memberId: meal.memberId, dates: [meal.date] };
    if (!checkMember(meal.memberId, ctx)) continue;
    if (!daySet.has(meal.date)) {
      error(
        "MEAL_OUTSIDE_MONTH",
        "A meal record belongs to a different month",
        ctx,
      );
      continue;
    }
    for (const n of [meal.personal, meal.guests]) {
      if (!Number.isSafeInteger(n) || n < 0) {
        error(
          "BAD_MEAL_COUNT",
          "Meal counts must be whole numbers, 0 or more",
          ctx,
        );
      }
    }
    const seen = recorded.get(meal.memberId) as Set<string>;
    if (seen.has(meal.date)) {
      error(
        "DUPLICATE_MEAL_ENTRY",
        `${name(meal.memberId)} has two meal records for one day`,
        ctx,
      );
      continue;
    }
    seen.add(meal.date);
    units.set(meal.memberId, (units.get(meal.memberId) ?? 0) + unitsOf(meal));
  }

  // Not recorded is not zero (§3.3): every participant needs every day recorded.
  const expectedDays = days.filter(
    (d) =>
      (!inputs.startedOn || d >= inputs.startedOn) &&
      (mode === "final" || !inputs.asOf || d <= inputs.asOf),
  );
  const participantIds = members.filter((m) => m.participates).map((m) => m.id);
  const missingByMember = missingDays(
    expectedDays,
    participantIds,
    inputs.meals,
  );
  for (const m of members) {
    const missing = missingByMember.get(m.id) ?? [];
    if (missing.length > 0) {
      monthEnd(
        "MISSING_MEAL_RECORDS",
        `${m.name} has no meal record for ${missing.length} day${missing.length === 1 ? "" : "s"}`,
        { memberId: m.id, dates: missing },
      );
    }
  }

  // ── Meal pool ─────────────────────────────────────────────────────────────
  let poolExpenses = live.filter((e) => e.method === "meal_pool");
  let pool = sum(poolExpenses.map((e) => e.amount));
  const totalUnits = sum(units.values());
  if (pool > 0 && totalUnits === 0) {
    monthEnd(
      "ZERO_MEAL_UNITS",
      `There are ${formatTaka(pool)} of groceries but no meals recorded, so the cost per meal can't be worked out.`,
    );
    if (mode === "provisional") {
      for (const e of poolExpenses) setAside.add(e.id);
      poolExpenses = [];
      pool = 0;
    }
  }

  // ── Electricity ───────────────────────────────────────────────────────────
  const electricityExpenses = live.filter((e) => e.method === "period_equal");
  const electricity = sum(electricityExpenses.map((e) => e.amount));
  const participants = members.filter((m) => m.participates && m.weight > 0);
  if (electricity > 0 && participants.length === 0) {
    error(
      "NO_PARTICIPANTS",
      "Nobody is taking part this month, so electricity can't be shared",
    );
  }

  // ── Payments ──────────────────────────────────────────────────────────────
  const confirmed: PaymentInput[] = [];
  for (const p of inputs.payments) {
    assertPoisha(p.amount, "payment");
    const ctx = { paymentId: p.id };
    if (p.from !== null) checkMember(p.from, ctx);
    if (p.to !== null) checkMember(p.to, ctx);
    if (p.status === "pending") {
      const who = p.from === null ? "the fund" : name(p.from);
      const to = p.to === null ? "the fund" : name(p.to);
      monthEnd(
        "PENDING_PAYMENT",
        `${formatTaka(p.amount)} from ${who} to ${to} is waiting to be confirmed or rejected`,
        ctx,
      );
    } else if (p.status === "confirmed") {
      confirmed.push(p);
    }
  }

  if (issues.some((i) => i.severity === "error")) return { ok: false, issues };

  // ── Shares ────────────────────────────────────────────────────────────────
  const included = live.filter((e) => !setAside.has(e.id));
  const mealShares =
    pool > 0
      ? allocate(
          pool,
          members.map((m) => ({
            key: m.id,
            order: m.sortOrder,
            weight: units.get(m.id) ?? 0,
          })),
        )
      : new Map<MemberId, number>();
  const electricityShares =
    electricity > 0
      ? allocate(
          electricity,
          participants.map((m) => ({
            key: m.id,
            order: m.sortOrder,
            weight: m.weight,
          })),
        )
      : new Map<MemberId, number>();

  // ── Lines ─────────────────────────────────────────────────────────────────
  const lines: StatementLine[] = members.map((m) => {
    const entries: Entry[] = [];
    const openingAmount = opening.get(m.id) ?? 0;
    if (openingAmount !== 0)
      entries.push({ type: "opening", amount: openingAmount });

    let fixedShare = 0;
    let otherShare = 0;
    let paidExpenses = 0;
    for (const e of included) {
      const share = e.allocations.find((a) => a.memberId === m.id)?.amount ?? 0;
      if (
        e.method !== "meal_pool" &&
        e.method !== "period_equal" &&
        share > 0
      ) {
        if (e.categoryKind === "fixed") fixedShare += share;
        else otherShare += share;
        entries.push({
          type: "expense_share",
          expenseId: e.id,
          amount: -share,
        });
      }
      if (e.payer.type === "member" && e.payer.memberId === m.id) {
        paidExpenses += e.amount;
        entries.push({
          type: "expense_paid",
          expenseId: e.id,
          amount: e.amount,
        });
      }
    }

    const mealUnits = units.get(m.id) ?? 0;
    const mealShare = mealShares.get(m.id) ?? 0;
    if (mealShare > 0 || mealUnits > 0) {
      entries.push({
        type: "meal_share",
        units: mealUnits,
        amount: -mealShare,
      });
    }
    const electricityShare = electricityShares.get(m.id) ?? 0;
    if (electricityShare > 0)
      entries.push({ type: "electricity_share", amount: -electricityShare });

    let contributions = 0;
    let settlementsSent = 0;
    let settlementsReceived = 0;
    let payoutsReceived = 0;
    for (const p of confirmed) {
      if (p.kind === "contribution" && p.from === m.id) {
        contributions += p.amount;
        entries.push({ type: "payment", paymentId: p.id, amount: p.amount });
      } else if (p.kind === "settlement" && p.from === m.id) {
        settlementsSent += p.amount;
        entries.push({ type: "payment", paymentId: p.id, amount: p.amount });
      } else if (p.kind === "settlement" && p.to === m.id) {
        settlementsReceived += p.amount;
        entries.push({ type: "payment", paymentId: p.id, amount: -p.amount });
      } else if (p.kind === "fund_payout" && p.to === m.id) {
        payoutsReceived += p.amount;
        entries.push({ type: "payment", paymentId: p.id, amount: -p.amount });
      }
    }

    const obligation = fixedShare + electricityShare + mealShare + otherShare;
    const credits =
      paidExpenses +
      contributions +
      settlementsSent -
      settlementsReceived -
      payoutsReceived;
    const closing = openingAmount + credits - obligation;
    assertPoisha(closing, "closing balance");

    if (sum(entries.map((x) => x.amount)) !== closing) {
      throw new EngineInvariantError(
        `${m.name}: explanation lines don't add up to the balance`,
      );
    }
    // Oldest debt first (Q-10): this month's credits pay off the oldest
    // debts, THEN this month's charges are added as new debt.
    const origins = ageBalance(
      ageBalance(openingOrigins.get(m.id) ?? [], credits, month),
      -obligation,
      month,
    );
    if (sum(origins.map((o) => o.amount)) !== closing) {
      throw new EngineInvariantError(
        `${m.name}: balance history doesn't add up`,
      );
    }

    return {
      memberId: m.id,
      opening: openingAmount,
      fixedShare,
      electricityShare,
      mealUnits,
      mealShare,
      otherShare,
      obligation,
      paidExpenses,
      contributions,
      settlementsSent,
      settlementsReceived,
      payoutsReceived,
      credits,
      closing,
      origins,
      entries,
    };
  });

  // ── Totals, fund and the reconciliation checks (§7 invariants) ────────────
  const byBucket = (pick: (e: ExpenseInput) => boolean) =>
    sum(included.filter(pick).map((e) => e.amount));
  const totalExpenses = byBucket(() => true);
  const fixed = byBucket(
    (e) =>
      e.categoryKind === "fixed" &&
      e.method !== "meal_pool" &&
      e.method !== "period_equal",
  );
  const other = totalExpenses - fixed - electricity - pool;
  const fundSpent = byBucket((e) => e.payer.type === "fund");
  const unpaidBills = byBucket((e) => e.payer.type === "unpaid");
  const contributions = sum(
    confirmed.filter((p) => p.kind === "contribution").map((p) => p.amount),
  );
  const payouts = sum(
    confirmed.filter((p) => p.kind === "fund_payout").map((p) => p.amount),
  );
  const fundClosing =
    inputs.fundCashOpening + contributions - fundSpent - payouts;

  if (sum(lines.map((l) => l.obligation)) !== totalExpenses) {
    throw new EngineInvariantError(
      "Shares don't add up to the month's expenses",
    );
  }
  if (sum(lines.map((l) => l.closing)) !== fundClosing - unpaidBills) {
    throw new EngineInvariantError(
      "Balances don't reconcile with the fund's cash and unpaid bills",
    );
  }
  if (fundClosing < 0) {
    issues.push({
      code: "FUND_NEGATIVE",
      severity: "warning",
      message: `By the records, the fund has spent ${formatTaka(-fundClosing)} more than was put in. A deposit may be missing.`,
    });
  }

  const statement: PeriodStatement = {
    month,
    engineVersion: ENGINE_VERSION,
    lines,
    totals: {
      expenses: totalExpenses,
      fixed,
      electricity,
      mealPool: pool,
      other,
      mealUnits: totalUnits,
      costPerMeal:
        totalUnits > 0
          ? Math.floor((2 * pool + totalUnits) / (2 * totalUnits))
          : null,
    },
    fund: {
      opening: inputs.fundCashOpening,
      contributions,
      spent: fundSpent,
      payouts,
      closing: fundClosing,
    },
    unpaidBills,
    setAside: [...setAside],
    setAsideAmount: sum(
      live.filter((e) => setAside.has(e.id)).map((e) => e.amount),
    ),
  };
  return { ok: true, statement, issues };
}
