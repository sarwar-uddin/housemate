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
