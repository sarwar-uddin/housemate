import { describe, expect, it } from "vitest";
import { computeShares, parsePercent } from "./shares";

const people = [
  { id: "a", sortOrder: 0 },
  { id: "b", sortOrder: 1 },
  { id: "c", sortOrder: 2 },
];

describe("parsePercent", () => {
  it.each([
    ["40", 4000],
    ["33.33", 3333],
    ["12.5", 1250],
    ["100", 10000],
    ["", 0],
    [" 30 %", 3000],
  ])("%j → %i basis points", (text, bp) => expect(parsePercent(text)).toBe(bp));

  it.each(["abc", "-5", "100.01", "33.333", "1000"])("rejects %j", (text) =>
    expect(parsePercent(text)).toBeNull(),
  );
});

describe("computeShares", () => {
  it("equal between the people chosen", () => {
    expect(
      computeShares(30000, { method: "equal", memberIds: ["a", "c"] }, people),
    ).toEqual({
      ok: true,
      shares: [
        { memberId: "a", amount: 15000, weight: 1 },
        { memberId: "c", amount: 15000, weight: 1 },
      ],
    });
  });

  it("equal needs somebody", () => {
    expect(
      computeShares(100, { method: "equal", memberIds: [] }, people),
    ).toEqual({
      ok: false,
      error: "Choose at least one person to share it.",
    });
  });

  it("percentages; a blank or 0% person isn't part of it", () => {
    const result = computeShares(
      120000,
      { method: "percentage", percents: { a: "40", b: "60", c: "" } },
      people,
    );
    expect(result).toEqual({
      ok: true,
      shares: [
        { memberId: "a", amount: 48000, weight: 4000 },
        { memberId: "b", amount: 72000, weight: 6000 },
      ],
    });
  });

  it("percentages must total 100", () => {
    const result = computeShares(
      100,
      { method: "percentage", percents: { a: "50", b: "40" } },
      people,
    );
    expect(result).toEqual({
      ok: false,
      error: "Percentages must add up to exactly 100% (they add up to 90.00%)",
    });
  });

  it("fixed amounts typed in taka must add up to the expense", () => {
    expect(
      computeShares(
        150000,
        { method: "fixed_amount", amounts: { a: "1,000", b: "500" } },
        people,
      ),
    ).toEqual({
      ok: true,
      shares: [
        { memberId: "a", amount: 100000, weight: 100000 },
        { memberId: "b", amount: 50000, weight: 50000 },
      ],
    });
    expect(
      computeShares(
        150000,
        { method: "fixed_amount", amounts: { a: "1000" } },
        people,
      ),
    ).toEqual({
      ok: false,
      error: "The shares must add up to the full amount.",
    });
  });

  it("meal pool and electricity have no shares until month end", () => {
    expect(computeShares(85000, { method: "meal_pool" }, people)).toEqual({
      ok: true,
      shares: [],
    });
    expect(computeShares(100000, { method: "period_equal" }, people)).toEqual({
      ok: true,
      shares: [],
    });
  });
});
