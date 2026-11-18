import { describe, expect, it } from "vitest";
import { balanceSentence, issueLine } from "./explain";

describe("balanceSentence", () => {
  it("says it in words, never with a bare minus sign", () => {
    expect(balanceSentence(-48000)).toBe("You owe ৳480");
    expect(balanceSentence(84000)).toBe("You're owed ৳840");
    expect(balanceSentence(0)).toBe("You're settled");
    expect(balanceSentence(-36000, "Bina")).toBe("Bina owes ৳360");
    expect(balanceSentence(100, "Bina")).toBe("Bina is owed ৳1");
  });
});

describe("issueLine", () => {
  it("names the missing days when there are only a few", () => {
    const names = new Map([["b", "Bina"]]);
    expect(
      issueLine(
        {
          code: "MISSING_MEAL_RECORDS",
          severity: "warning",
          message: "",
          memberId: "b",
          dates: ["2026-11-17", "2026-11-18"],
        },
        names,
      ),
    ).toBe("Bina has no meal record for Tue 17 Nov, Wed 18 Nov.");
  });
});
