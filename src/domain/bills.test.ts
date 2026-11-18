import { describe, expect, it } from "vitest";
import { type BillRule, billShares, ruleFor } from "./bills";

const people = [
  { id: "A", sortOrder: 0 },
  { id: "B", sortOrder: 1 },
  { id: "C", sortOrder: 2 },
];
const fixedRent: BillRule = {
  effectiveFrom: "2026-11-01",
  method: "fixed_amount",
  shares: [
    { memberId: "A", amount: 600000 },
    { memberId: "B", amount: 450000 },
    { memberId: "C", amount: 450000 },
  ],
};

describe("ruleFor", () => {
  const rules = [
    { effectiveFrom: "2026-11-01", id: "nov" },
    { effectiveFrom: "2027-01-01", id: "jan" },
  ];
  it("uses the latest rule that has started", () => {
    expect(ruleFor(rules, "2026-12-01")?.id).toBe("nov");
    expect(ruleFor(rules, "2027-03-01")?.id).toBe("jan");
  });
  it("no rule before the first one starts", () => {
    expect(ruleFor(rules, "2026-10-01")).toBeNull();
  });
});

describe("billShares", () => {
  it("fixed amounts, when the bill is as expected", () => {
    expect(billShares(1500000, 1500000, fixedRent, people)).toEqual({
      needsAllocation: false,
      shares: [
        { memberId: "A", amount: 600000, weight: 600000 },
        { memberId: "B", amount: 450000, weight: 450000 },
        { memberId: "C", amount: 450000, weight: 450000 },
      ],
    });
  });

  it("fixed amounts, but the bill came in different: flagged for an admin", () => {
    expect(billShares(1550000, 1500000, fixedRent, people)).toEqual({
      needsAllocation: true,
      shares: [],
    });
  });

  it("percentages follow whatever the bill comes to", () => {
    const wifi: BillRule = {
      effectiveFrom: "2026-11-01",
      method: "percentage",
      shares: [
        { memberId: "A", basisPoints: 4000 },
        { memberId: "B", basisPoints: 3000 },
        { memberId: "C", basisPoints: 3000 },
      ],
    };
    expect(
      billShares(130000, 120000, wifi, people).shares.map((s) => s.amount),
    ).toEqual([52000, 39000, 39000]);
  });

  it("equal between everyone living here", () => {
    const maid: BillRule = {
      effectiveFrom: "2026-11-01",
      method: "equal",
      shares: [],
    };
    expect(
      billShares(300000, 300000, maid, people).shares.map((s) => s.amount),
    ).toEqual([100000, 100000, 100000]);
  });
});
