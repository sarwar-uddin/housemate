import { describe, expect, it } from "vitest";
import { daysInMonth, isValidDate, monthOf } from "./dates";

describe("dates", () => {
  it("knows month lengths, including leap years", () => {
    expect(daysInMonth("2026-11-01")).toHaveLength(30);
    expect(daysInMonth("2026-12-01")).toHaveLength(31);
    expect(daysInMonth("2026-02-01")).toHaveLength(28);
    expect(daysInMonth("2028-02-01")).toHaveLength(29);
    expect(daysInMonth("2026-11-01").at(-1)).toBe("2026-11-30");
  });

  it("finds the month of a date", () => {
    expect(monthOf("2026-11-18")).toBe("2026-11-01");
  });

  it("rejects impossible dates", () => {
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("2026-13-01")).toBe(false);
    expect(isValidDate("18/11/2026")).toBe(false);
    expect(() => daysInMonth("2026-11-18")).toThrow(RangeError);
  });
});
