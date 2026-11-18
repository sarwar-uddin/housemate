import type { Entry, Issue, PeriodStatement } from "@/domain/accounting";
import { dayLabel } from "@/domain/dates";
import { formatTaka } from "@/domain/money";

/** "You owe ৳480" / "You're owed ৳840" / "You're settled" */
export function balanceSentence(closing: number, who = "You"): string {
  const are = who === "You" ? "You're" : `${who} is`;
  const owe = who === "You" ? "owe" : "owes";
  if (closing === 0) return `${are} settled`;
  return closing < 0
    ? `${who} ${owe} ${formatTaka(-closing)}`
    : `${are} owed ${formatTaka(closing)}`;
}

/** One plain-English line per entry of a balance. */
export function entryLabel(
  entry: Entry,
  statement: PeriodStatement,
  names: { expenses: Map<string, string>; payments: Map<string, string> },
): string {
  switch (entry.type) {
    case "opening":
      return entry.amount < 0
        ? "Owed from earlier months"
        : "Credit from earlier months";
    case "expense_share":
      return `Your share of ${names.expenses.get(entry.expenseId) ?? "an expense"}`;
    case "expense_paid":
      return `You paid for ${names.expenses.get(entry.expenseId) ?? "an expense"}`;
    case "meal_share": {
      const per = statement.totals.costPerMeal;
      return `Your ${entry.units} meal${entry.units === 1 ? "" : "s"}${per ? ` at about ${formatTaka(per)} each` : ""}`;
    }
    case "electricity_share":
      return "Your share of electricity";
    case "payment":
      return names.payments.get(entry.paymentId) ?? "Payment";
  }
}

/** Issues rewritten for the live view: what isn't counted yet and why. */
export function issueLine(issue: Issue, names: Map<string, string>): string {
  if (issue.code === "MISSING_MEAL_RECORDS" && issue.dates) {
    const who = names.get(issue.memberId ?? "") ?? "Someone";
    const days =
      issue.dates.length <= 3
        ? issue.dates.map(dayLabel).join(", ")
        : `${issue.dates.length} days`;
    return `${who} has no meal record for ${days}.`;
  }
  return issue.message;
}

/** Stable React key: each (type, expense/payment) appears once per balance. */
export function entryKey(entry: Entry): string {
  if (entry.type === "expense_share" || entry.type === "expense_paid")
    return `${entry.type}-${entry.expenseId}`;
  if (entry.type === "payment") return `payment-${entry.paymentId}`;
  return entry.type;
}

const monthName = (m: string) =>
  [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ][Number(m.slice(5, 7)) - 1];

/**
 * "Of this, ৳300 is still owed from October." Only for debts, and only when
 * some of it is older than this month (oldest debt is paid first, §7).
 */
export function agingSentence(
  origins: readonly { month: string; amount: number }[],
  month: string,
): string | null {
  const older = origins.filter((o) => o.amount < 0 && o.month < month);
  if (older.length === 0) return null;
  const parts = older.map(
    (o) => `${formatTaka(-o.amount)} from ${monthName(o.month)}`,
  );
  const list =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
  return `Of this, ${list} is still owed from before.`;
}

export type Suggestion = {
  kind: "contribution" | "fund_payout" | "settlement";
  from: string | null;
  to: string | null;
  amount: number;
  optional: boolean;
};

/** A settle-up suggestion in words, from `me`'s point of view where it involves them. */
export function suggestionSentence(
  s: Suggestion,
  names: Map<string, string>,
  me: string,
): string {
  const n = (id: string | null) =>
    id === me ? "You" : (names.get(id ?? "") ?? "Someone");
  if (s.kind === "contribution") {
    return s.from === me
      ? `Put ${formatTaka(s.amount)} into the fund`
      : `${n(s.from)} puts ${formatTaka(s.amount)} into the fund`;
  }
  if (s.kind === "fund_payout") {
    return s.to === me
      ? `You can take ${formatTaka(s.amount)} back from the fund, or leave it as credit for next month`
      : `${n(s.to)} can take ${formatTaka(s.amount)} back from the fund, or leave it as credit`;
  }
  if (s.from === me) return `Pay ${n(s.to)} ${formatTaka(s.amount)}`;
  if (s.to === me) return `${n(s.from)} pays you ${formatTaka(s.amount)}`;
  return `${n(s.from)} pays ${n(s.to)} ${formatTaka(s.amount)}`;
}
