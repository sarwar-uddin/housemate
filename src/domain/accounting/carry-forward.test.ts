import { describe, expect, it } from "vitest";
import { carryForward } from "./carry-forward";
import { computeStatement } from "./statement";
import {
  fixedBill,
  fund,
  groceries,
  inputs,
  mealsFor,
  members,
  NOV,
  paidBy,
  payment,
  recharge,
  tk,
} from "./test-fixtures";
import type { PeriodInputs, PeriodStatement } from "./types";

const DEC = "2026-12-01";

function statementOf(input: PeriodInputs): PeriodStatement {
  const result = computeStatement(input, "final");
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.statement;
}

describe("carry-forward across months", () => {
  const abc = members("A", "B", "C");
  const november = () =>
    statementOf(
      inputs({
        members: abc,
        expenses: [
          fixedBill(
            15000,
            { A: 6000, B: 4500, C: 4500 },
            { payer: fund, id: "rent-nov" },
          ),
          groceries(9000, { payer: fund, id: "bazar-nov" }),
        ],
        meals: mealsFor(NOV, { A: 30, B: 30, C: 30 }),
        payments: [
          payment("contribution", "A", null, 10000, "confirmed", "dep-a"),
          payment("contribution", "B", null, 8000, "confirmed", "dep-b"),
          payment("contribution", "C", null, 5000, "confirmed", "dep-c"),
        ],
      }),
    );

  it("November's closing balances become December's opening, with the fund's cash", () => {
    const nov = november();
    expect(nov.lines.map((l) => l.closing)).toEqual([
      tk(1000),
      tk(500),
      tk(-2500),
    ]);
    const carried = carryForward(nov);
    expect(carried.opening.map((o) => o.amount)).toEqual([
      tk(1000),
      tk(500),
      tk(-2500),
    ]);
    expect(carried.fundCashOpening).toBe(tk(-1000));
  });

  it("a carried debt is not a new expense, and is paid off oldest first", () => {
    const carried = carryForward(november());
    const dec = statementOf(
      inputs({
        month: DEC,
        members: abc,
        ...carried,
        expenses: [recharge(900, { payer: paidBy("A") })],
        meals: mealsFor(DEC, { A: 0, B: 0, C: 0 }),
        payments: [payment("contribution", "C", null, 2000)],
      }),
    );
    expect(dec.totals.expenses).toBe(tk(900)); // only December's own expense
    const C = dec.lines[2];
    // C: −2 500 carried, −300 electricity, +2 000 paid → −800
    expect(C?.closing).toBe(tk(-800));
    // the ৳2 000 paid off November's debt first: ৳500 of November and all of
    // December's ৳300 remain
    expect(C?.origins).toEqual([
      { month: NOV, amount: tk(-500) },
      { month: DEC, amount: tk(-300) },
    ]);
    // still reconciles with the fund
    expect(dec.lines.reduce((t, l) => t + l.closing, 0)).toBe(dec.fund.closing);
  });

  it("finalized history doesn't change when next month's rent split changes", () => {
    const before = november();
    // December uses a new 5 000 / 5 000 / 5 000 rule; November's bill keeps its own snapshot
    statementOf(
      inputs({
        month: DEC,
        members: abc,
        ...carryForward(before),
        expenses: [
          fixedBill(15000, { A: 5000, B: 5000, C: 5000 }, { payer: fund }),
        ],
        meals: mealsFor(DEC, { A: 0, B: 0, C: 0 }),
        payments: [payment("contribution", "A", null, 20000)],
      }),
    );
    expect(november()).toEqual(before);
  });
});

describe("determinism", () => {
  it("the order records arrive in never changes the statement", () => {
    const base = inputs({
      members: members("A", "B", "C"),
      expenses: [
        groceries(1000, { payer: paidBy("A"), id: "g1" }),
        groceries(333.33, { payer: paidBy("B"), id: "g2" }),
        recharge(777.77, { payer: paidBy("C"), id: "r1" }),
      ],
      meals: mealsFor(NOV, { A: 31, B: 47, C: 12 }),
      payments: [payment("settlement", "C", "A", 100, "confirmed", "p1")],
    });
    const reversed: PeriodInputs = {
      ...base,
      members: [...base.members].reverse(),
      expenses: [...base.expenses].reverse(),
      meals: [...base.meals].reverse(),
      payments: [...base.payments].reverse(),
    };
    expect(computeStatement(reversed, "final")).toEqual(
      computeStatement(base, "final"),
    );
  });
});
