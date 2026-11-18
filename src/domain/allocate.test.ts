import { describe, expect, it } from "vitest";
import {
  AllocationError,
  allocate,
  checkFixedAmounts,
  splitEqual,
  splitPercentage,
} from "./allocate";

const abc = [
  { key: "A", order: 0 },
  { key: "B", order: 1 },
  { key: "C", order: 2 },
];
const values = (m: Map<string, number>) => [...m.values()];
const sum = (m: Map<string, number>) => values(m).reduce((a, b) => a + b, 0);

describe("equal split (electricity, equal expenses)", () => {
  it("৳1 500 between three is ৳500 each", () => {
    expect(values(splitEqual(150000, abc))).toEqual([50000, 50000, 50000]);
  });

  it("৳100 between three: the spare poisha goes to the first in order", () => {
    expect(values(splitEqual(10000, abc))).toEqual([3334, 3333, 3333]);
  });

  it("two spare poisha go to the first two", () => {
    expect(values(splitEqual(10001, abc))).toEqual([3334, 3334, 3333]);
  });

  it("a fixed tie-break order, not the order people were passed in", () => {
    const reversed = [...abc].reverse();
    expect(splitEqual(10000, reversed).get("A")).toBe(3334);
  });

  it("splitting nothing gives everyone nothing", () => {
    expect(values(splitEqual(0, abc))).toEqual([0, 0, 0]);
  });
});

describe("percentage split", () => {
  it("WiFi ৳1 200 at 40/30/30 is ৳480 / ৳360 / ৳360", () => {
    const shares = splitPercentage(120000, [
      { key: "A", order: 0, basisPoints: 4000 },
      { key: "B", order: 1, basisPoints: 3000 },
      { key: "C", order: 2, basisPoints: 3000 },
    ]);
    expect(values(shares)).toEqual([48000, 36000, 36000]);
  });

  it("rent ৳15 000 at 40/30/30 is ৳6 000 / ৳4 500 / ৳4 500", () => {
    const shares = splitPercentage(1500000, [
      { key: "A", order: 0, basisPoints: 4000 },
      { key: "B", order: 1, basisPoints: 3000 },
      { key: "C", order: 2, basisPoints: 3000 },
    ]);
    expect(values(shares)).toEqual([600000, 450000, 450000]);
  });

  it("an awkward amount still adds up exactly", () => {
    const shares = splitPercentage(99999, [
      { key: "A", order: 0, basisPoints: 3333 },
      { key: "B", order: 1, basisPoints: 3333 },
      { key: "C", order: 2, basisPoints: 3334 },
    ]);
    expect(sum(shares)).toBe(99999);
  });

  it.each([
    [[4000, 3000, 2000], "90.00%"],
    [[4000, 3000, 3001], "100.01%"],
  ])("rejects %j (adds up to %s)", (bps, total) => {
    const people = bps.map((basisPoints, i) => ({
      key: i,
      order: i,
      basisPoints,
    }));
    expect(() => splitPercentage(100000, people)).toThrow(
      `Percentages must add up to exactly 100% (they add up to ${total})`,
    );
  });
});

describe("fixed amounts", () => {
  it("rent typed as ৳6 000 / ৳4 500 / ৳4 500 matches ৳15 000", () => {
    const shares = checkFixedAmounts(1500000, [
      { key: "A", amount: 600000 },
      { key: "B", amount: 450000 },
      { key: "C", amount: 450000 },
    ]);
    expect(values(shares)).toEqual([600000, 450000, 450000]);
  });

  it("rejects shares that don't add up to the bill", () => {
    expect(() =>
      checkFixedAmounts(1500000, [
        { key: "A", amount: 600000 },
        { key: "B", amount: 450000 },
        { key: "C", amount: 400000 },
      ]),
    ).toThrow(
      "Shares add up to 1450000 poisha but the expense is 1500000 poisha",
    );
  });
});

describe("meal-style weights", () => {
  it("৳18 000 over 75 / 60 / 45 meals is ৳7 500 / ৳6 000 / ৳4 500", () => {
    const shares = allocate(1800000, [
      { key: "A", order: 0, weight: 75 },
      { key: "B", order: 1, weight: 60 },
      { key: "C", order: 2, weight: 45 },
    ]);
    expect(values(shares)).toEqual([750000, 600000, 450000]);
  });

  it("someone with zero weight pays nothing, even with spare poisha around", () => {
    const shares = allocate(10001, [
      { key: "A", order: 0, weight: 0 },
      { key: "B", order: 1, weight: 1 },
      { key: "C", order: 2, weight: 2 },
    ]);
    expect(shares.get("A")).toBe(0);
    expect(sum(shares)).toBe(10001);
  });

  it("the largest remainder wins the spare poisha before tie-break order does", () => {
    // 100 × 1/3 = 33.33…, 100 × 2/3 = 66.66… → B has the bigger remainder
    const shares = allocate(100, [
      { key: "A", order: 0, weight: 1 },
      { key: "B", order: 1, weight: 2 },
    ]);
    expect(values(shares)).toEqual([33, 67]);
  });
});

describe("refuses to guess", () => {
  it.each([
    ["nobody", 100, [], "NO_RECIPIENTS"],
    [
      "all zero weights (no meals at all)",
      100,
      [{ key: "A", order: 0, weight: 0 }],
      "ZERO_TOTAL_WEIGHT",
    ],
    [
      "a negative amount",
      -1,
      [{ key: "A", order: 0, weight: 1 }],
      "NEGATIVE_AMOUNT",
    ],
    [
      "a fractional weight",
      100,
      [{ key: "A", order: 0, weight: 1.5 }],
      "BAD_WEIGHT",
    ],
    [
      "the same person twice",
      100,
      [
        { key: "A", order: 0, weight: 1 },
        { key: "A", order: 1, weight: 1 },
      ],
      "DUPLICATE_KEY",
    ],
    [
      "two people with the same order",
      100,
      [
        { key: "A", order: 0, weight: 1 },
        { key: "B", order: 0, weight: 1 },
      ],
      "DUPLICATE_ORDER",
    ],
  ])("%s", (_label, amount, shares, code) => {
    try {
      allocate(amount, shares);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(AllocationError);
      expect((error as AllocationError).code).toBe(code);
    }
  });

  it("a fractional amount", () => {
    expect(() => allocate(10.5, [{ key: "A", order: 0, weight: 1 }])).toThrow(
      RangeError,
    );
  });
});

// Small seeded random generator so failures are reproducible.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe("properties, over 5 000 random splits", () => {
  it("parts always add up, stay within one poisha of the exact share, and don't depend on input order", () => {
    const random = rng(20261119);
    const int = (max: number) => Math.floor(random() * (max + 1));
    // collect problems and assert once: thousands of expect() calls are slow
    const problems: string[] = [];

    for (let run = 0; run < 5000; run++) {
      const people = 1 + int(7);
      const amount = int(run % 10 === 0 ? 100_000_000_000 : 5_000_000);
      const shares = Array.from({ length: people }, (_, i) => ({
        key: `m${i}`,
        order: i,
        weight: int(run % 3 === 0 ? 10_000 : 200),
      }));
      if (shares.every((s) => s.weight === 0))
        shares[0] = { key: "m0", order: 0, weight: 1 };
      const total = shares.reduce((t, s) => t + s.weight, 0);
      const result = allocate(amount, shares);

      if (sumOf(result) !== amount)
        problems.push(`run ${run}: parts don't add up`);
      for (const s of shares) {
        const exact = (amount * s.weight) / total;
        const got = result.get(s.key) as number;
        if (got < Math.floor(exact) || got > Math.ceil(exact)) {
          problems.push(`run ${run}: ${s.key} got ${got}, exact ${exact}`);
        }
      }
      const shuffled = [...shares].sort(() => random() - 0.5);
      const again = allocate(amount, shuffled);
      for (const s of shares) {
        if (again.get(s.key) !== result.get(s.key))
          problems.push(`run ${run}: order-dependent`);
      }
    }
    expect(problems).toEqual([]);
  }, 30_000);
});

function sumOf(m: Map<string, number>) {
  let t = 0;
  for (const v of m.values()) t += v;
  return t;
}
