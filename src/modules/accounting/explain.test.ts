import { describe, expect, it } from "vitest";
import {
  agingSentence,
  balanceSentence,
  issueLine,
  suggestionSentence,
} from "./explain";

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

describe("agingSentence", () => {
  it("names the older months still owed", () => {
    expect(
      agingSentence(
        [
          { month: "2026-09-01", amount: -18000 },
          { month: "2026-10-01", amount: -30000 },
          { month: "2026-11-01", amount: -5000 },
        ],
        "2026-11-01",
      ),
    ).toBe(
      "Of this, ৳180 from September and ৳300 from October is still owed from before.",
    );
  });
  it("says nothing when all of it is this month's, or it's credit", () => {
    expect(
      agingSentence([{ month: "2026-11-01", amount: -5000 }], "2026-11-01"),
    ).toBeNull();
    expect(
      agingSentence([{ month: "2026-10-01", amount: 5000 }], "2026-11-01"),
    ).toBeNull();
  });
});

describe("suggestionSentence", () => {
  const names = new Map([
    ["a", "Anis"],
    ["b", "Bina"],
  ]);
  it("speaks to the person reading it", () => {
    expect(
      suggestionSentence(
        {
          kind: "contribution",
          from: "b",
          to: null,
          amount: 15000,
          optional: false,
        },
        names,
        "b",
      ),
    ).toBe("Put ৳150 into the fund");
    expect(
      suggestionSentence(
        {
          kind: "contribution",
          from: "b",
          to: null,
          amount: 15000,
          optional: false,
        },
        names,
        "a",
      ),
    ).toBe("Bina puts ৳150 into the fund");
    expect(
      suggestionSentence(
        {
          kind: "fund_payout",
          from: null,
          to: "a",
          amount: 5000,
          optional: true,
        },
        names,
        "a",
      ),
    ).toBe(
      "You can take ৳50 back from the fund, or leave it as credit for next month",
    );
    expect(
      suggestionSentence(
        {
          kind: "settlement",
          from: "a",
          to: "b",
          amount: 48000,
          optional: false,
        },
        names,
        "b",
      ),
    ).toBe("Anis pays you ৳480");
  });
});
