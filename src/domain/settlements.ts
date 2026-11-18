import { assertPoisha } from "./money";

export type Balance = { memberId: string; closing: number; sortOrder: number };

export type Transfer =
  | {
      kind: "contribution";
      from: string;
      to: null;
      amount: number;
      optional: false;
    }
  | {
      kind: "fund_payout";
      from: null;
      to: string;
      amount: number;
      optional: true;
    }
  | {
      kind: "settlement";
      from: string;
      to: string;
      amount: number;
      optional: false;
    };

/**
 * Who should pay whom to settle the month (accounting model §8).
 *
 * With the fund (our normal case): everyone who owes puts that amount into the
 * fund. Anyone owed money may take a payout from the fund, or leave it as credit
 * for next month, so payouts are optional.
 *
 * Without a fund: match the largest debtor with the largest creditor until
 * everyone is square. That needs at most (people − 1) transfers.
 * Ties are broken by sortOrder, so the same balances always give the same advice.
 */
export function suggestSettlements(
  balances: readonly Balance[],
  { usesFund }: { usesFund: boolean },
): Transfer[] {
  for (const b of balances) assertPoisha(b.closing, "balance");
  const ordered = [...balances].sort((a, b) => a.sortOrder - b.sortOrder);

  if (usesFund) {
    return [
      ...ordered
        .filter((b) => b.closing < 0)
        .map(
          (b): Transfer => ({
            kind: "contribution",
            from: b.memberId,
            to: null,
            amount: -b.closing,
            optional: false,
          }),
        ),
      ...ordered
        .filter((b) => b.closing > 0)
        .map(
          (b): Transfer => ({
            kind: "fund_payout",
            from: null,
            to: b.memberId,
            amount: b.closing,
            optional: true,
          }),
        ),
    ];
  }

  const total = ordered.reduce((t, b) => t + b.closing, 0);
  if (total !== 0) {
    throw new RangeError(
      `Without a fund, balances must add up to zero (they add up to ${total})`,
    );
  }
  const debtors = ordered
    .filter((b) => b.closing < 0)
    .map((b) => ({ ...b, left: -b.closing }));
  const creditors = ordered
    .filter((b) => b.closing > 0)
    .map((b) => ({ ...b, left: b.closing }));
  const biggest = <T extends { left: number; sortOrder: number }>(list: T[]) =>
    list
      .filter((x) => x.left > 0)
      .sort((a, b) =>
        b.left === a.left ? a.sortOrder - b.sortOrder : b.left - a.left,
      )[0];

  const transfers: Transfer[] = [];
  for (;;) {
    const debtor = biggest(debtors);
    const creditor = biggest(creditors);
    if (!debtor || !creditor) break;
    const amount = Math.min(debtor.left, creditor.left);
    transfers.push({
      kind: "settlement",
      from: debtor.memberId,
      to: creditor.memberId,
      amount,
      optional: false,
    });
    debtor.left -= amount;
    creditor.left -= amount;
  }
  return transfers;
}
