import { describe, expect, it } from "vitest";
import { ageBalance, previousMonth } from "./aging";

const NOV = "2026-11-01";

describe("ageBalance: oldest debt is paid off first", () => {
  it("A owed ৳2 000 from October, paid ৳1 520 net in November: ৳480 of October is left", () => {
    expect(
      ageBalance([{ month: "2026-10-01", amount: -200000 }], 152000, NOV),
    ).toEqual([{ month: "2026-10-01", amount: -48000 }]);
  });

  it("payments clear September before October", () => {
    expect(
      ageBalance(
        [
          { month: "2026-10-01", amount: -50000 },
          { month: "2026-09-01", amount: -30000 },
        ],
        40000,
        NOV,
      ),
    ).toEqual([{ month: "2026-10-01", amount: -40000 }]);
  });

  it("new debt this month is added as November's", () => {
    expect(
      ageBalance([{ month: "2026-10-01", amount: -10000 }], -25000, NOV),
    ).toEqual([
      { month: "2026-10-01", amount: -10000 },
      { month: NOV, amount: -25000 },
    ]);
  });

  it("paying more than all old debt turns into a November credit", () => {
    expect(
      ageBalance([{ month: "2026-10-01", amount: -10000 }], 30000, NOV),
    ).toEqual([{ month: NOV, amount: 20000 }]);
  });

  it("an old credit is used up before new debt appears", () => {
    expect(
      ageBalance([{ month: "2026-10-01", amount: 10000 }], -25000, NOV),
    ).toEqual([{ month: NOV, amount: -15000 }]);
  });

  it("no change keeps the history as it was", () => {
    expect(
      ageBalance([{ month: "2026-10-01", amount: -10000 }], 0, NOV),
    ).toEqual([{ month: "2026-10-01", amount: -10000 }]);
  });

  it("settling exactly leaves nothing", () => {
    expect(
      ageBalance([{ month: "2026-10-01", amount: -10000 }], 10000, NOV),
    ).toEqual([]);
  });
});

describe("previousMonth", () => {
  it("handles the new year", () => {
    expect(previousMonth("2027-01-01")).toBe("2026-12-01");
    expect(previousMonth("2026-11-01")).toBe("2026-10-01");
  });
});
