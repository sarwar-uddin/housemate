import { describe, expect, it } from "vitest";
import {
  axisTaka,
  balanceTrendSentence,
  depositProgress,
  groupSpending,
  mealRateSentence,
  niceTicks,
  percent,
  shortMonth,
} from "./insights";

describe("groupSpending", () => {
  it("groups by category, largest first, skipping voided", () => {
    const { parts, total } = groupSpending([
      { category: "Groceries", amount: 500_00, voided: false },
      { category: "Rent", amount: 2000_00, voided: false },
      { category: "Groceries", amount: 300_00, voided: false },
      { category: "Rent", amount: 999_00, voided: true },
      { category: null, amount: 200_00, voided: false },
    ]);
    expect(total).toBe(3000_00);
    expect(parts.map((p) => [p.name, p.amount])).toEqual([
      ["Rent", 2000_00],
      ["Groceries", 800_00],
      ["Other", 200_00],
    ]);
    expect(parts.reduce((s, p) => s + p.share, 0)).toBeCloseTo(1);
  });

  it("folds the tail into Everything else", () => {
    const rows = [9, 8, 7, 6, 5, 4, 3].map((n) => ({
      category: `C${n}`,
      amount: n * 100,
      voided: false,
    }));
    const { parts, total } = groupSpending(rows, 4);
    expect(parts.map((p) => p.name)).toEqual([
      "C9",
      "C8",
      "C7",
      "Everything else",
    ]);
    expect(parts.at(-1)?.amount).toBe((6 + 5 + 4 + 3) * 100);
    expect(parts.reduce((s, p) => s + p.amount, 0)).toBe(total);
  });

  it("is empty for a new household", () => {
    expect(groupSpending([])).toEqual({ parts: [], total: 0 });
  });
});

describe("percent", () => {
  it("never shows 0% for a real part", () => {
    expect(percent(0.004)).toBe("<1%");
    expect(percent(0.236)).toBe("24%");
    expect(percent(0)).toBe("0%");
  });
});

describe("depositProgress", () => {
  const dep = (
    id: string,
    from: string,
    amount: number,
    status: "pending" | "confirmed" | "rejected" = "confirmed",
  ) => ({
    id,
    kind: "contribution" as const,
    from,
    amount,
    status,
    reversalOf: null,
  });

  it("counts confirmed deposits only, and not undone ones", () => {
    const lines = depositProgress(
      [
        { memberId: "s", amount: 3300_00 },
        { memberId: "r", amount: 3000_00 },
      ],
      [
        dep("a", "s", 3300_00), // the wrong-date one, undone below
        dep("b", "s", 3300_00),
        dep("c", "r", 1000_00),
        dep("d", "r", 500_00, "pending"),
        {
          id: "u",
          kind: "fund_payout",
          from: null,
          amount: 3300_00,
          status: "confirmed",
          reversalOf: "a",
        },
      ],
    );
    expect(lines).toEqual([
      {
        memberId: "s",
        target: 3300_00,
        paid: 3300_00,
        remaining: 0,
        extra: 0,
        fill: 1,
      },
      {
        memberId: "r",
        target: 3000_00,
        paid: 1000_00,
        remaining: 2000_00,
        extra: 0,
        fill: 1 / 3,
      },
    ]);
  });

  it("a rejected or pending undo leaves the deposit counted", () => {
    const [line] = depositProgress(
      [{ memberId: "s", amount: 1000_00 }],
      [
        dep("a", "s", 1500_00),
        {
          id: "u",
          kind: "fund_payout",
          from: null,
          amount: 1500_00,
          status: "rejected",
          reversalOf: "a",
        },
      ],
    );
    expect(line?.paid).toBe(1500_00);
    expect(line?.extra).toBe(500_00);
    expect(line?.fill).toBe(1);
  });
});

describe("niceTicks", () => {
  it("covers the range with clean steps and includes zero", () => {
    expect(niceTicks(-480_00, 840_00)).toEqual([-500_00, 0, 500_00, 1000_00]);
    expect(niceTicks(1200_00, 2600_00)).toEqual([0, 1000_00, 2000_00, 3000_00]);
  });

  it("handles a flat series", () => {
    const t = niceTicks(0, 0);
    expect(t[0]).toBe(0);
    expect(t.length).toBeGreaterThan(1);
  });
});

describe("axisTaka", () => {
  it("full under ten thousand, compact above", () => {
    expect(axisTaka(2000_00, false)).toBe("৳2,000");
    expect(axisTaka(25000_00, true)).toBe("৳25K");
    expect(axisTaka(-1500_00, true)).toBe("−৳1.5K");
  });
});

describe("sentences", () => {
  it("describes the balance trend", () => {
    expect(
      balanceTrendSentence([
        { month: "2026-10-01", value: -480_00 },
        { month: "2026-11-01", value: 840_00 },
      ]),
    ).toBe("From Oct to Nov: owing ৳480 at the start, owed ৳840 now.");
    expect(balanceTrendSentence([])).toBe("No months yet.");
  });

  it("describes the meal rate", () => {
    expect(
      mealRateSentence([
        { month: "2026-09-01", value: 60_00 },
        { month: "2026-10-01", value: 72_50 },
        { month: "2026-11-01", value: 65_00 },
      ]),
    ).toBe(
      "A meal costs about ৳65 in Nov. Cheapest ৳60 (Sep), dearest ৳72.50 (Oct).",
    );
  });

  it("short month", () => {
    expect(shortMonth("2026-02-01")).toBe("Feb");
  });
});
