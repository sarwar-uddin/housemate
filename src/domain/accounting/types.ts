// Inputs and outputs of the accounting engine. Plain data: the engine never
// reads the database or the clock. Amounts are poisha.

export type MemberId = string;

export type AllocationMethod =
  | "equal"
  | "fixed_amount"
  | "percentage"
  | "meal_pool"
  | "period_equal";

export type CategoryKind = "fixed" | "electricity" | "grocery" | "other";

export type Payer =
  | { type: "member"; memberId: MemberId }
  | { type: "fund" }
  | { type: "unpaid" };

export type PeriodMember = {
  id: MemberId;
  name: string;
  /** Fixed tie-break order for rounding. */
  sortOrder: number;
  /** Takes part in this month's equal splits (electricity) and meal checks. */
  participates: boolean;
  /** Weight in equal splits; 1 for everyone (no pro-rating, decision Q-4). */
  weight: number;
};

export type ExpenseInput = {
  id: string;
  description: string;
  categoryKind: CategoryKind;
  method: AllocationMethod;
  amount: number;
  payer: Payer;
  /** Stored shares (equal, fixed, percentage). Empty for meal_pool / period_equal. */
  allocations: { memberId: MemberId; amount: number }[];
  needsAllocation: boolean;
  voided: boolean;
};

export type MealEntryInput = {
  memberId: MemberId;
  date: string;
  personal: number;
  guests: number;
};

export type PaymentInput = {
  id: string;
  kind: "contribution" | "settlement" | "fund_payout";
  /** null = the fund */
  from: MemberId | null;
  /** null = the fund */
  to: MemberId | null;
  amount: number;
  status: "pending" | "confirmed" | "rejected";
};

/** Where an opening balance came from: signed amounts per month (§7 aging). */
export type Origin = { month: string; amount: number };

export type OpeningBalance = {
  memberId: MemberId;
  amount: number;
  /** Must add up to `amount`. Omitted = all from the previous month. */
  origins?: Origin[];
};

export type Mode =
  /** Live "this month so far": problems become warnings, affected items are set aside. */
  | "provisional"
  /** Month end: any problem blocks the statement. */
  | "final";

export type PeriodInputs = {
  /** "YYYY-MM-01" */
  month: string;
  members: PeriodMember[];
  opening: OpeningBalance[];
  fundCashOpening: number;
  expenses: ExpenseInput[];
  meals: MealEntryInput[];
  payments: PaymentInput[];
  /** Provisional only: meal days after this date aren't expected yet. */
  asOf?: string;
  /**
   * The household's first day in the app. Meal days before it aren't expected
   * (a household that starts mid-month isn't asked about days before it existed).
   */
  startedOn?: string;
};

export type IssueCode =
  | "UNKNOWN_MEMBER"
  | "OPENING_IMBALANCE"
  | "ALLOCATION_MISMATCH"
  | "MEAL_OUTSIDE_MONTH"
  | "DUPLICATE_MEAL_ENTRY"
  | "BAD_MEAL_COUNT"
  | "NO_PARTICIPANTS"
  | "ZERO_MEAL_UNITS"
  | "MISSING_MEAL_RECORDS"
  | "NEEDS_ALLOCATION"
  | "UNPAID_EXPENSE"
  | "PENDING_PAYMENT"
  | "FUND_NEGATIVE"
  /** a finalized month recomputes differently from its saved snapshot */
  | "SNAPSHOT_DIFFERS";

export type Issue = {
  code: IssueCode;
  severity: "error" | "warning";
  message: string;
  memberId?: MemberId;
  expenseId?: string;
  paymentId?: string;
  dates?: string[];
};

/** One line of "how was my balance calculated". Positive = in your favour. */
export type Entry =
  | { type: "opening"; amount: number }
  | { type: "expense_share"; expenseId: string; amount: number }
  | { type: "meal_share"; units: number; amount: number }
  | { type: "electricity_share"; amount: number }
  | { type: "expense_paid"; expenseId: string; amount: number }
  | { type: "payment"; paymentId: string; amount: number };

export type StatementLine = {
  memberId: MemberId;
  opening: number;
  fixedShare: number;
  electricityShare: number;
  mealUnits: number;
  mealShare: number;
  otherShare: number;
  /** fixed + electricity + meal + other */
  obligation: number;
  paidExpenses: number;
  contributions: number;
  settlementsSent: number;
  settlementsReceived: number;
  payoutsReceived: number;
  /** paid + contributions + sent − received − payouts */
  credits: number;
  /** opening + credits − obligation. Positive: owed money. Negative: owes. */
  closing: number;
  /** closing broken down by the month each part arose in */
  origins: Origin[];
  entries: Entry[];
};

export type PeriodStatement = {
  month: string;
  engineVersion: string;
  lines: StatementLine[];
  totals: {
    expenses: number;
    fixed: number;
    electricity: number;
    mealPool: number;
    other: number;
    mealUnits: number;
    /** pool ÷ units rounded to the poisha. For display only, never multiplied back. */
    costPerMeal: number | null;
  };
  fund: {
    opening: number;
    contributions: number;
    spent: number;
    payouts: number;
    closing: number;
  };
  unpaidBills: number;
  /** Expense ids left out of a provisional statement, with the reason in `issues`. */
  setAside: string[];
  /** Their total: spent, but not shared out yet. */
  setAsideAmount: number;
};

export type StatementResult =
  | { ok: true; statement: PeriodStatement; issues: Issue[] }
  | { ok: false; issues: Issue[] };
