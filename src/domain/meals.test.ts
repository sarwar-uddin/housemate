import { describe, expect, it } from "vitest";
import { missingDays, monthSummary } from "./meals";

const days = ["2026-11-01", "2026-11-02", "2026-11-03"];

describe("missingDays", () => {
  it("a recorded zero is not missing; no record is", () => {
    const result = missingDays(
      days,
      ["A", "B"],
      [
        { memberId: "A", date: "2026-11-01" },
        { memberId: "A", date: "2026-11-02" },
        { memberId: "B", date: "2026-11-02" },
      ],
    );
    expect(result.get("A")).toEqual(["2026-11-03"]);
    expect(result.get("B")).toEqual(["2026-11-01", "2026-11-03"]);
  });
});

describe("monthSummary", () => {
  const records = [
    { memberId: "A", date: "2026-11-01", personal: 2, guests: 2 },
    { memberId: "B", date: "2026-11-01", personal: 0, guests: 0 },
    { memberId: "A", date: "2026-11-02", personal: 3, guests: 0 },
  ];
  const summary = monthSummary({
    days,
    memberIds: ["A", "B"],
    records,
    lastExpectedDay: "2026-11-02",
  });

  it("totals per person, guests counted for the host", () => {
    expect(summary.people).toEqual([
      {
        memberId: "A",
        personal: 5,
        guests: 2,
        units: 7,
        recordedDays: 2,
        missingDays: [],
      },
      {
        memberId: "B",
        personal: 0,
        guests: 0,
        units: 0,
        recordedDays: 1,
        missingDays: ["2026-11-02"],
      },
    ]);
    expect(summary.totalUnits).toBe(7);
  });

  it("per day: total units, who is missing, and days not expected yet", () => {
    expect(summary.days).toEqual([
      { date: "2026-11-01", units: 4, missing: [], expected: true },
      { date: "2026-11-02", units: 3, missing: ["B"], expected: true },
      { date: "2026-11-03", units: null, missing: [], expected: false },
    ]);
  });

  it("a day where everyone recorded zero shows 0, not 'nothing recorded'", () => {
    const zero = monthSummary({
      days: ["2026-11-01"],
      memberIds: ["A"],
      records: [{ memberId: "A", date: "2026-11-01", personal: 0, guests: 0 }],
      lastExpectedDay: "2026-11-01",
    });
    expect(zero.days[0]?.units).toBe(0);
  });

  it("days before the household started in the app aren't expected", () => {
    const later = monthSummary({
      days,
      memberIds: ["A"],
      records: [{ memberId: "A", date: "2026-11-03", personal: 1, guests: 0 }],
      lastExpectedDay: "2026-11-03",
      firstExpectedDay: "2026-11-03",
    });
    expect(later.people[0]?.missingDays).toEqual([]);
    expect(later.days.map((d) => d.expected)).toEqual([false, false, true]);
  });
});
