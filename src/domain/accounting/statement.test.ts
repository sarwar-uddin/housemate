import { describe, expect, it } from "vitest";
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
  sharedExpense,
  tk,
  unpaid,
} from "./test-fixtures";
import type { PeriodInputs, StatementLine } from "./types";

function ok(input: PeriodInputs, mode: "final" | "provisional" = "final") {
  const result = computeStatement(input, mode);
  if (!result.ok)
    throw new Error(
      `expected a statement, got: ${JSON.stringify(result.issues, null, 2)}`,
    );
  return result;
}
const line = (lines: StatementLine[], id: string) =>
  lines.find((l) => l.memberId === id) as StatementLine;
const codes = (input: PeriodInputs, mode: "final" | "provisional" = "final") =>
  computeStatement(input, mode).issues.map((i) => `${i.severity}:${i.code}`);

describe("worked example §10: no fund, everyone pays things directly", () => {
  const abc = members("A", "B", "C");
  const example = inputs({
    members: abc,
    opening: [
      { memberId: "A", amount: tk(-2000) },
      { memberId: "B", amount: tk(2000) },
    ],
    expenses: [
      fixedBill(
        15000,
        { A: 6000, B: 4500, C: 4500 },
        { payer: paidBy("A"), description: "Rent" },
      ),
      sharedExpense(
        1200,
        { A: 480, B: 360, C: 360 },
        {
          payer: paidBy("B"),
          description: "WiFi",
          kind: "fixed",
          method: "percentage",
        },
      ),
      recharge(1000, { payer: paidBy("A") }),
      recharge(500, { payer: paidBy("C") }),
      groceries(10000, { payer: paidBy("B") }),
      groceries(8000, { payer: paidBy("C") }),
    ],
    meals: mealsFor(NOV, { A: 75, B: 60, C: 45 }),
    payments: [payment("settlement", "C", "B", 1000)],
  });
  // computed inside each test (not at load time), so a bug shows as a failed test
  const run = () => {
    const { statement, issues } = ok(example);
    const [A, B, C] = ["A", "B", "C"].map((id) =>
      line(statement.lines, id),
    ) as [StatementLine, StatementLine, StatementLine];
    return { statement, issues, A, B, C };
  };

  it("shares: rent, WiFi, electricity and the meal pool", () => {
    const { statement, A, B, C } = run();
    expect([A.fixedShare, B.fixedShare, C.fixedShare]).toEqual([
      tk(6480),
      tk(4860),
      tk(4860),
    ]);
    expect([
      A.electricityShare,
      B.electricityShare,
      C.electricityShare,
    ]).toEqual([tk(500), tk(500), tk(500)]);
    expect([A.mealUnits, B.mealUnits, C.mealUnits]).toEqual([75, 60, 45]);
    expect([A.mealShare, B.mealShare, C.mealShare]).toEqual([
      tk(7500),
      tk(6000),
      tk(4500),
    ]);
    expect(statement.totals.costPerMeal).toBe(tk(100));
  });

  it("obligations total exactly the month's expenses", () => {
    const { statement, A, B, C } = run();
    expect([A.obligation, B.obligation, C.obligation]).toEqual([
      tk(14480),
      tk(11360),
      tk(9860),
    ]);
    expect(statement.totals.expenses).toBe(tk(35700));
  });

  it("closing balances: A owes ৳480, B is owed ৳840, C owes ৳360", () => {
    const { issues, A, B, C } = run();
    expect([A.closing, B.closing, C.closing]).toEqual([
      tk(-480),
      tk(840),
      tk(-360),
    ]);
    expect(A.closing + B.closing + C.closing).toBe(0);
    expect(issues).toEqual([]);
  });

  it("A's payments cleared October's ৳2 000 first, so the ৳480 left is November's", () => {
    const { A, C } = run();
    expect(A.origins).toEqual([{ month: NOV, amount: tk(-480) }]);
    expect(C.origins).toEqual([{ month: NOV, amount: tk(-360) }]);
  });

  it("every balance is explained line by line", () => {
    const { A, B, C } = run();
    for (const l of [A, B, C]) {
      expect(l.entries.reduce((t, e) => t + e.amount, 0)).toBe(l.closing);
    }
    expect(C.entries).toContainEqual({
      type: "payment",
      paymentId: expect.any(String),
      amount: tk(1000),
    });
    expect(B.entries).toContainEqual({
      type: "meal_share",
      units: 60,
      amount: tk(-6000),
    });
  });
});

describe("worked example §11: the fund (our normal case)", () => {
  const run = () =>
    ok(
      inputs({
        members: members("A", "B", "C"),
        expenses: [
          fixedBill(
            15000,
            { A: 6000, B: 4500, C: 4500 },
            { payer: fund, description: "Rent for October" },
          ),
          recharge(1500, { payer: fund }),
          groceries(9000, { payer: fund }),
          groceries(600, { payer: paidBy("A") }),
        ],
        meals: mealsFor(NOV, { A: 50, B: 40, C: 30 }),
        payments: [
          payment("contribution", "A", null, 10000),
          payment("contribution", "B", null, 10000),
          payment("contribution", "C", null, 7000),
        ],
      }),
    ).statement;

  it("closing: A +৳100, B +৳1 800, C −৳400", () => {
    expect(run().lines.map((l) => l.closing)).toEqual([
      tk(100),
      tk(1800),
      tk(-400),
    ]);
  });

  it("the fund holds ৳1 500, which equals the sum of balances", () => {
    const statement = run();
    const closing = statement.lines.map((l) => l.closing);
    expect(statement.fund).toEqual({
      opening: 0,
      contributions: tk(27000),
      spent: tk(25500),
      payouts: 0,
      closing: tk(1500),
    });
    expect(closing.reduce((a, b) => a + b, 0)).toBe(statement.fund.closing);
  });

  it("A gets credit for groceries bought personally", () => {
    expect(line(run().lines, "A").paidExpenses).toBe(tk(600));
  });
});

describe("meals", () => {
  const ab = members("A", "B");

  it("guests count for their host at the same rate", () => {
    const meals = mealsFor(NOV, { A: 30, B: 30 });
    meals[0] = { ...(meals[0] as (typeof meals)[0]), guests: 2 }; // A had 2 guests on day 1
    const { statement } = ok(
      inputs({
        members: ab,
        meals,
        expenses: [groceries(620, { payer: fund })],
      }),
      "provisional",
    );
    expect(line(statement.lines, "A").mealUnits).toBe(32);
    expect(line(statement.lines, "A").mealShare).toBe(tk(320));
    expect(line(statement.lines, "B").mealShare).toBe(tk(300));
  });

  it("rounding: shares still add up exactly to the pool", () => {
    const { statement } = ok(
      inputs({
        members: members("A", "B", "C"),
        meals: mealsFor(NOV, { A: 31, B: 31, C: 31 }),
        expenses: [groceries(100, { payer: fund })],
        payments: [payment("contribution", "A", null, 100)],
      }),
    );
    expect(statement.lines.map((l) => l.mealShare)).toEqual([3334, 3333, 3333]);
  });

  it("groceries but zero meals: final refuses instead of dividing by zero", () => {
    const zero = inputs({
      members: ab,
      expenses: [groceries(500, { payer: paidBy("A") })],
    });
    const result = computeStatement(zero, "final");
    expect(result.ok).toBe(false);
    expect(result.issues.map((i) => i.code)).toEqual(["ZERO_MEAL_UNITS"]);
    expect(result.issues[0]?.message).toContain(
      "৳500 of groceries but no meals recorded",
    );
  });

  it("groceries but zero meals: provisional sets the groceries aside, and still reconciles", () => {
    const zero = inputs({
      members: ab,
      expenses: [
        groceries(500, { payer: paidBy("A") }),
        recharge(100, { payer: paidBy("B") }),
      ],
    });
    const { statement, issues } = ok(zero, "provisional");
    expect(issues.map((i) => `${i.severity}:${i.code}`)).toEqual([
      "warning:ZERO_MEAL_UNITS",
    ]);
    expect(statement.setAside).toHaveLength(1);
    expect(statement.setAsideAmount).toBe(tk(500));
    expect(line(statement.lines, "A").paidExpenses).toBe(0); // credit set aside with the cost
    expect(statement.lines.map((l) => l.closing)).toEqual([tk(-50), tk(50)]);
  });

  it("a day with no record is not a zero day", () => {
    const meals = mealsFor(NOV, { A: 30, B: 30 }).filter(
      (m) =>
        !(
          m.memberId === "B" &&
          (m.date === "2026-11-07" || m.date === "2026-11-08")
        ),
    );
    const result = computeStatement(inputs({ members: ab, meals }), "final");
    expect(result.ok).toBe(false);
    expect(result.issues).toEqual([
      expect.objectContaining({
        code: "MISSING_MEAL_RECORDS",
        memberId: "B",
        dates: ["2026-11-07", "2026-11-08"],
        message: "B has no meal record for 2 days",
      }),
    ]);
  });

  it("recorded zero is fine", () => {
    expect(
      codes(inputs({ members: ab, meals: mealsFor(NOV, { A: 0, B: 0 }) })),
    ).toEqual([]);
  });

  it("during the month, only days up to today are expected", () => {
    const meals = mealsFor(NOV, { A: 30, B: 30 }).filter(
      (m) => m.date <= "2026-11-18",
    );
    expect(
      codes(inputs({ members: ab, meals, asOf: "2026-11-18" }), "provisional"),
    ).toEqual([]);
    expect(
      codes(inputs({ members: ab, meals, asOf: "2026-11-19" }), "provisional"),
    ).toEqual(["warning:MISSING_MEAL_RECORDS", "warning:MISSING_MEAL_RECORDS"]);
  });

  it("a household that started mid-month isn't asked about days before it existed", () => {
    const meals = mealsFor(NOV, { A: 30, B: 30 }).filter(
      (m) => m.date >= "2026-11-18",
    );
    expect(
      codes(inputs({ members: ab, meals, startedOn: "2026-11-18" })),
    ).toEqual([]);
    expect(codes(inputs({ members: ab, meals }))).toEqual([
      "error:MISSING_MEAL_RECORDS",
      "error:MISSING_MEAL_RECORDS",
    ]);
  });

  it("someone not taking part this month isn't expected to record meals", () => {
    const people = members("A", "B");
    (people[1] as (typeof people)[1]).participates = false;
    const meals = mealsFor(NOV, { A: 30 });
    expect(codes(inputs({ members: people, meals }))).toEqual([]);
  });

  it("rejects duplicate and out-of-month records", () => {
    const meals = mealsFor(NOV, { A: 0, B: 0 });
    meals.push({ memberId: "A", date: "2026-11-01", personal: 1, guests: 0 });
    meals.push({ memberId: "A", date: "2026-12-01", personal: 1, guests: 0 });
    expect(codes(inputs({ members: ab, meals }))).toEqual([
      "error:DUPLICATE_MEAL_ENTRY",
      "error:MEAL_OUTSIDE_MONTH",
    ]);
  });
});

describe("electricity", () => {
  it("total of all recharges, split equally, whoever paid", () => {
    const { statement } = ok(
      inputs({
        members: members("A", "B", "C"),
        expenses: [
          recharge(1000, { payer: paidBy("A") }),
          recharge(500, { payer: paidBy("A") }),
          recharge(100, { payer: paidBy("C") }),
        ],
      }),
    );
    expect(statement.totals.electricity).toBe(tk(1600));
    expect(statement.lines.map((l) => l.electricityShare)).toEqual([
      53334, 53333, 53333,
    ]);
    expect(statement.lines.map((l) => l.paidExpenses)).toEqual([
      tk(1500),
      0,
      tk(100),
    ]);
  });

  it("is rounded once on the month's total, not per recharge", () => {
    const { statement } = ok(
      inputs({
        members: members("A", "B", "C"),
        expenses: [
          recharge(1, { payer: fund }),
          recharge(1, { payer: fund }),
          recharge(1, { payer: fund }),
        ],
        payments: [payment("contribution", "A", null, 3)],
      }),
    );
    // per-recharge rounding would give A 34+34+34 = 102 poisha; monthly gives 100 each
    expect(statement.lines.map((l) => l.electricityShare)).toEqual([
      100, 100, 100,
    ]);
  });

  it("nobody taking part: refuses", () => {
    const people = members("A");
    (people[0] as (typeof people)[0]).participates = false;
    expect(
      codes(
        inputs({
          members: people,
          meals: [],
          expenses: [recharge(100, { payer: paidBy("A") })],
        }),
      ),
    ).toEqual(["error:NO_PARTICIPANTS"]);
  });
});

describe("payments", () => {
  const ab = members("A", "B");
  const base = {
    members: ab,
    expenses: [sharedExpense(1000, { A: 500, B: 500 }, { payer: paidBy("A") })],
  };

  it("partial payment leaves the rest outstanding", () => {
    const { statement } = ok(
      inputs({ ...base, payments: [payment("settlement", "B", "A", 200)] }),
    );
    expect(statement.lines.map((l) => l.closing)).toEqual([tk(300), tk(-300)]);
  });

  it("pending payments don't count yet, and block the month from closing", () => {
    const pending = inputs({
      ...base,
      payments: [payment("settlement", "B", "A", 500, "pending")],
    });
    expect(codes(pending)).toEqual(["error:PENDING_PAYMENT"]);
    const { statement, issues } = ok(pending, "provisional");
    expect(statement.lines.map((l) => l.closing)).toEqual([tk(500), tk(-500)]);
    expect(issues[0]?.message).toBe(
      "৳500 from B to A is waiting to be confirmed or rejected",
    );
  });

  it("rejected payments are ignored", () => {
    const { statement } = ok(
      inputs({
        ...base,
        payments: [payment("settlement", "B", "A", 500, "rejected")],
      }),
    );
    expect(statement.lines.map((l) => l.closing)).toEqual([tk(500), tk(-500)]);
  });

  it("a reversal cancels the original exactly", () => {
    const { statement } = ok(
      inputs({
        ...base,
        payments: [
          payment("settlement", "B", "A", 500),
          payment("settlement", "A", "B", 500),
        ],
      }),
    );
    expect(statement.lines.map((l) => l.closing)).toEqual([tk(500), tk(-500)]);
  });

  it("a payment between residents is not an expense and not a contribution", () => {
    const { statement } = ok(
      inputs({ ...base, payments: [payment("settlement", "B", "A", 500)] }),
    );
    expect(statement.totals.expenses).toBe(tk(1000));
    expect(statement.fund.contributions).toBe(0);
  });

  it("a fund payout reduces the fund and the recipient's credit", () => {
    const { statement } = ok(
      inputs({
        members: ab,
        opening: [{ memberId: "A", amount: tk(300) }],
        fundCashOpening: tk(300),
        payments: [payment("fund_payout", null, "A", 300)],
      }),
    );
    expect(statement.lines.map((l) => l.closing)).toEqual([0, 0]);
    expect(statement.fund.closing).toBe(0);
  });

  it("the fund going below zero is flagged", () => {
    const { issues } = ok(
      inputs({
        members: ab,
        expenses: [sharedExpense(100, { A: 50, B: 50 }, { payer: fund })],
      }),
    );
    expect(issues.map((i) => i.code)).toEqual(["FUND_NEGATIVE"]);
  });
});

describe("expenses that can't be counted yet", () => {
  const ab = members("A", "B");

  it("a bill whose amount changed needs a re-split before the month closes", () => {
    const bill = {
      ...fixedBill(
        1300,
        { A: 600, B: 600 },
        { payer: paidBy("A"), description: "WiFi" },
      ),
      needsAllocation: true,
    };
    expect(codes(inputs({ members: ab, expenses: [bill] }))).toEqual([
      "error:NEEDS_ALLOCATION",
    ]);
    const { statement } = ok(
      inputs({ members: ab, expenses: [bill] }),
      "provisional",
    );
    expect(statement.setAside).toEqual([bill.id]);
    expect(statement.lines.map((l) => l.closing)).toEqual([0, 0]);
  });

  it("an unpaid bill counts as owed, and blocks closing until someone has paid it", () => {
    const bill = fixedBill(
      1000,
      { A: 500, B: 500 },
      { payer: unpaid, description: "Water" },
    );
    expect(codes(inputs({ members: ab, expenses: [bill] }))).toEqual([
      "error:UNPAID_EXPENSE",
    ]);
    const { statement } = ok(
      inputs({ members: ab, expenses: [bill] }),
      "provisional",
    );
    expect(statement.unpaidBills).toBe(tk(1000));
    expect(statement.lines.map((l) => l.closing)).toEqual([tk(-500), tk(-500)]);
  });

  it("voided expenses are ignored completely", () => {
    const voided = {
      ...sharedExpense(1000, { A: 500, B: 500 }, { payer: paidBy("A") }),
      voided: true,
    };
    const { statement } = ok(inputs({ members: ab, expenses: [voided] }));
    expect(statement.totals.expenses).toBe(0);
  });

  it("shares that don't add up are refused even if the database let them through", () => {
    const broken = sharedExpense(
      1000,
      { A: 500, B: 400 },
      { payer: paidBy("A") },
    );
    expect(codes(inputs({ members: ab, expenses: [broken] }))).toEqual([
      "error:ALLOCATION_MISMATCH",
    ]);
  });

  it("several people paying different expenses all get credit", () => {
    const { statement } = ok(
      inputs({
        members: members("A", "B", "C"),
        expenses: [
          sharedExpense(
            300,
            { A: 100, B: 100, C: 100 },
            { payer: paidBy("A") },
          ),
          sharedExpense(
            600,
            { A: 200, B: 200, C: 200 },
            { payer: paidBy("B") },
          ),
          sharedExpense(
            900,
            { A: 300, B: 300, C: 300 },
            { payer: paidBy("C") },
          ),
        ],
      }),
    );
    expect(statement.lines.map((l) => l.closing)).toEqual([
      tk(-300),
      0,
      tk(300),
    ]);
  });
});

describe("opening balances", () => {
  it("must match the fund's cash: a debt has to be owed to someone", () => {
    const lopsided = inputs({
      members: members("A", "B"),
      opening: [{ memberId: "A", amount: tk(-2000) }],
    });
    const result = computeStatement(lopsided, "final");
    expect(result.issues.map((i) => i.code)).toEqual(["OPENING_IMBALANCE"]);
    expect(result.issues[0]?.message).toContain(
      "add up to −৳2,000 but the fund holds ৳0",
    );
  });

  it("a carried balance is not a new expense", () => {
    const { statement } = ok(
      inputs({
        members: members("A", "B"),
        opening: [
          { memberId: "A", amount: tk(-2000) },
          { memberId: "B", amount: tk(2000) },
        ],
      }),
    );
    expect(statement.totals.expenses).toBe(0);
    expect(statement.lines.map((l) => l.obligation)).toEqual([0, 0]);
    expect(statement.lines.map((l) => l.closing)).toEqual([
      tk(-2000),
      tk(2000),
    ]);
  });

  it("refers only to people in the month", () => {
    expect(
      codes(
        inputs({
          members: members("A"),
          opening: [{ memberId: "Z", amount: 0 }],
        }),
      ),
    ).toContain("error:UNKNOWN_MEMBER");
  });
});
