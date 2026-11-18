import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  dayLabel,
  daysInMonth,
  dhakaDateTime,
  isValidDate,
  monthLabel,
  monthOf,
  todayInDhaka,
  weekday,
} from "./dates";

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

describe("calendar helpers", () => {
  it("moves across month and year ends", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addMonths("2026-11-01", 2)).toBe("2027-01-01");
    expect(addMonths("2026-01-01", -1)).toBe("2025-12-01");
  });

  it("labels days and months without relying on the phone's locale", () => {
    expect(dayLabel("2026-11-18")).toBe("Wed 18 Nov");
    expect(monthLabel("2026-11-01")).toBe("November 2026");
    expect(weekday("2026-11-21")).toBe(6);
  });

  it("knows today in Dhaka even when the server is in UTC", () => {
    // 19:30 UTC on the 18th is 01:30 on the 19th in Dhaka
    expect(todayInDhaka(new Date("2026-11-18T19:30:00Z"))).toBe("2026-11-19");
    expect(todayInDhaka(new Date("2026-11-18T17:59:59Z"))).toBe("2026-11-18");
  });
});

describe("dhakaDateTime", () => {
  it("shows a timestamp in Dhaka time", () => {
    expect(dhakaDateTime("2026-11-18T15:40:00Z")).toBe("18 Nov, 21:40");
    expect(dhakaDateTime("2026-11-18T19:05:00Z")).toBe("19 Nov, 01:05");
  });
});
