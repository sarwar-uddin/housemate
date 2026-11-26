import { describe, expect, it } from "vitest";
import type { MonthEntry } from "@/modules/accounting/queries";
import { balancePoints, mealRatePoints } from "./series";

type Entry = Pick<MonthEntry, "month" | "result">;

const ok = (
  month: string,
  closing: Record<string, number>,
  costPerMeal: number | null,
): Entry =>
  ({
    month,
    result: {
      ok: true,
      statement: {
        lines: Object.entries(closing).map(([memberId, c]) => ({
          memberId,
          closing: c,
        })),
        totals: { costPerMeal },
      },
    },
  }) as unknown as Entry;

const broken = (month: string): Entry =>
  ({
    month,
    result: { ok: false, issues: [], memberNames: new Map() },
  }) as unknown as Entry;

const history = [
  ok("2026-09-01", { s: -480_00, r: 480_00 }, 60_00),
  ok("2026-10-01", { r: 100_00 }, null), // s had not joined yet
  broken("2026-11-01"),
  ok("2026-12-01", { s: 840_00 }, 72_50),
];

describe("balancePoints", () => {
  it("takes my closing balance from each month that worked out", () => {
    expect(balancePoints(history, "s")).toEqual([
      { month: "2026-09-01", value: -480_00 },
      { month: "2026-12-01", value: 840_00 },
    ]);
  });
});

describe("mealRatePoints", () => {
  it("skips months with no cost per meal", () => {
    expect(mealRatePoints(history)).toEqual([
      { month: "2026-09-01", value: 60_00 },
      { month: "2026-12-01", value: 72_50 },
    ]);
  });
});
