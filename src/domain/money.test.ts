import { describe, expect, it } from "vitest";
import { formatTaka, MAX_AMOUNT, parseTaka, sumPoisha } from "./money";

describe("parseTaka", () => {
  it.each([
    ["1500", 150000],
    ["1,500", 150000],
    ["1,500.5", 150050],
    ["1500.05", 150005],
    ["৳ 850", 85000],
    ["  85 ", 8500],
    [".5", 50],
    ["0", 0],
    ["007", 700],
    ["১৫০০", 150000],
    ["১,৫০০.৭৫", 150075],
  ])("reads %j as %i poisha", (input, poisha) => {
    expect(parseTaka(input)).toEqual({ ok: true, poisha });
  });

  it.each([
    ["", "Please enter an amount."],
    ["   ", "Please enter an amount."],
    ["-50", "Amounts can't be negative."],
    ["10.255", "Use at most 2 digits after the decimal point."],
    ["12abc", "Please enter an amount like 1500 or 1,500.50."],
    ["1.2.3", "Please enter an amount like 1500 or 1,500.50."],
    ["1e5", "Please enter an amount like 1500 or 1,500.50."],
    ["1000000001", "That amount is too large."],
    ["99999999999", "That amount is too large."],
  ])("rejects %j", (input, error) => {
    expect(parseTaka(input)).toEqual({ ok: false, error });
  });

  it("accepts exactly the maximum", () => {
    expect(parseTaka("1,00,00,00,000")).toEqual({
      ok: true,
      poisha: MAX_AMOUNT,
    });
  });
});

describe("formatTaka", () => {
  it.each([
    [0, "৳0"],
    [50, "৳0.50"],
    [85000, "৳850"],
    [150000, "৳1,500"],
    [150005, "৳1,500.05"],
    [1500000, "৳15,000"],
    [15000000, "৳1,50,000"],
    [1234567890, "৳1,23,45,678.90"],
    [-48000, "−৳480"],
  ])("shows %i poisha as %s", (poisha, text) => {
    expect(formatTaka(poisha)).toBe(text);
  });

  it("round-trips with parseTaka", () => {
    for (const poisha of [1, 99, 100, 123456, 15000000, MAX_AMOUNT]) {
      const parsed = parseTaka(formatTaka(poisha));
      expect(parsed).toEqual({ ok: true, poisha });
    }
  });

  it("refuses fractional poisha", () => {
    expect(() => formatTaka(0.5)).toThrow(RangeError);
  });
});

describe("sumPoisha", () => {
  it("adds whole poisha", () => {
    expect(sumPoisha([100, 250, 1])).toBe(351);
  });
  it("refuses floats instead of silently rounding", () => {
    expect(() => sumPoisha([100, 0.1])).toThrow(RangeError);
  });
});
