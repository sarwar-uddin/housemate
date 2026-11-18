import { describe, expect, it } from "vitest";
import { depositStatus } from "./deposits";

describe("depositStatus", () => {
  it("adds up confirmed deposits against each person's target", () => {
    expect(
      depositStatus(
        [
          { memberId: "A", amount: 1200000 },
          { memberId: "B", amount: 900000 },
        ],
        [
          { memberId: "A", amount: 500000 },
          { memberId: "A", amount: 700000 },
          { memberId: "B", amount: 1000000 },
        ],
      ),
    ).toEqual([
      {
        memberId: "A",
        target: 1200000,
        paid: 1200000,
        remaining: 0,
        overpaid: 0,
      },
      {
        memberId: "B",
        target: 900000,
        paid: 1000000,
        remaining: 0,
        overpaid: 100000,
      },
    ]);
  });

  it("nothing paid yet means the whole target remains", () => {
    expect(
      depositStatus([{ memberId: "A", amount: 500 }], [])[0]?.remaining,
    ).toBe(500);
  });
});
