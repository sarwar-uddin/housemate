import { assertPoisha } from "./money";

/**
 * The one way Housemate splits money: the largest-remainder method
 * (docs/02-accounting-model.md §4).
 *
 *   base_i = floor(amount × w_i / W)
 *   the leftover poisha (always fewer than the number of people) go one each
 *   to the largest remainders; ties go to the lower `order`.
 *
 * Exact (parts always add up to the amount), deterministic, and never more than
 * one poisha away from the "true" share. BigInt inside so amount × weight can't
 * overflow.
 */
export type ShareInput<K> = { key: K; weight: number; order: number };

export type AllocationErrorCode =
  | "NO_RECIPIENTS"
  | "ZERO_TOTAL_WEIGHT"
  | "BAD_WEIGHT"
  | "NEGATIVE_AMOUNT"
  | "DUPLICATE_KEY"
  | "DUPLICATE_ORDER"
  | "PERCENT_NOT_100"
  | "FIXED_MISMATCH";

export class AllocationError extends Error {
  constructor(
    readonly code: AllocationErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AllocationError";
  }
}

export function allocate<K>(
  amount: number,
  shares: readonly ShareInput<K>[],
): Map<K, number> {
  assertPoisha(amount);
  if (amount < 0)
    throw new AllocationError(
      "NEGATIVE_AMOUNT",
      "Cannot split a negative amount",
    );
  if (shares.length === 0)
    throw new AllocationError("NO_RECIPIENTS", "Nobody to split between");
  if (new Set(shares.map((s) => s.key)).size !== shares.length) {
    throw new AllocationError("DUPLICATE_KEY", "The same person appears twice");
  }
  if (new Set(shares.map((s) => s.order)).size !== shares.length) {
    throw new AllocationError(
      "DUPLICATE_ORDER",
      "Two people share a tie-break order",
    );
  }
  for (const s of shares) {
    if (!Number.isSafeInteger(s.weight) || s.weight < 0) {
      throw new AllocationError(
        "BAD_WEIGHT",
        `Weights must be whole numbers ≥ 0, got ${s.weight}`,
      );
    }
  }

  const total = shares.reduce((t, s) => t + BigInt(s.weight), 0n);
  if (total === 0n) {
    throw new AllocationError(
      "ZERO_TOTAL_WEIGHT",
      "All weights are zero, so there is nothing to split by",
    );
  }

  const a = BigInt(amount);
  const rows = shares.map((s) => {
    const product = a * BigInt(s.weight);
    return { share: s, base: product / total, remainder: product % total };
  });
  let leftover = a - rows.reduce((t, r) => t + r.base, 0n);

  const byRemainder = [...rows].sort((x, y) =>
    x.remainder === y.remainder
      ? x.share.order - y.share.order
      : x.remainder > y.remainder
        ? -1
        : 1,
  );
  const result = new Map<K, number>();
  for (const row of byRemainder) {
    const bonus = leftover > 0n ? 1n : 0n;
    leftover -= bonus;
    result.set(row.share.key, Number(row.base + bonus));
  }
  // keep the caller's order in the Map
  return new Map(shares.map((s) => [s.key, result.get(s.key) as number]));
}

export function splitEqual<K>(
  amount: number,
  people: readonly { key: K; order: number; weight?: number }[],
): Map<K, number> {
  return allocate(
    amount,
    people.map((p) => ({ key: p.key, order: p.order, weight: p.weight ?? 1 })),
  );
}

/** Percentages as basis points (40% = 4000); they must total exactly 10 000. */
export function splitPercentage<K>(
  amount: number,
  people: readonly { key: K; order: number; basisPoints: number }[],
): Map<K, number> {
  const total = people.reduce((t, p) => t + p.basisPoints, 0);
  if (total !== 10_000) {
    throw new AllocationError(
      "PERCENT_NOT_100",
      `Percentages must add up to exactly 100% (they add up to ${(total / 100).toFixed(2)}%)`,
    );
  }
  return allocate(
    amount,
    people.map((p) => ({ key: p.key, order: p.order, weight: p.basisPoints })),
  );
}

/** Fixed amounts are typed in, not computed; they must add up to the expense. */
export function checkFixedAmounts<K>(
  amount: number,
  people: readonly { key: K; amount: number }[],
): Map<K, number> {
  const total = people.reduce((t, p) => {
    assertPoisha(p.amount);
    if (p.amount < 0)
      throw new AllocationError(
        "NEGATIVE_AMOUNT",
        "A share cannot be negative",
      );
    return t + p.amount;
  }, 0);
  if (total !== amount) {
    throw new AllocationError(
      "FIXED_MISMATCH",
      `Shares add up to ${total} poisha but the expense is ${amount} poisha`,
    );
  }
  return new Map(people.map((p) => [p.key, p.amount]));
}
