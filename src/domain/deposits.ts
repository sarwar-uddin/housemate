// Monthly deposits (accounting model §2): what the Manager asked each person
// to put into the fund, against confirmed deposits so far. Not part of the
// balance calculation; it's the "have you paid in yet?" view.

export type DepositLine = {
  memberId: string;
  target: number;
  paid: number;
  remaining: number;
  overpaid: number;
};

export function depositStatus(
  targets: readonly { memberId: string; amount: number }[],
  confirmedContributions: readonly { memberId: string; amount: number }[],
): DepositLine[] {
  return targets.map((t) => {
    const paid = confirmedContributions
      .filter((c) => c.memberId === t.memberId)
      .reduce((s, c) => s + c.amount, 0);
    return {
      memberId: t.memberId,
      target: t.amount,
      paid,
      remaining: Math.max(0, t.amount - paid),
      overpaid: Math.max(0, paid - t.amount),
    };
  });
}
