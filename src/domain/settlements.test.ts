import { describe, expect, it } from "vitest";
import { type Balance, suggestSettlements } from "./settlements";

const b = (memberId: string, closing: number, sortOrder: number): Balance => ({
  memberId,
  closing,
  sortOrder,
});

describe("without a fund", () => {
  it("worked example §10: A pays B ৳480, C pays B ৳360", () => {
    expect(
      suggestSettlements(
        [b("A", -48000, 0), b("B", 84000, 1), b("C", -36000, 2)],
        { usesFund: false },
      ),
    ).toEqual([
      {
        kind: "settlement",
        from: "A",
        to: "B",
        amount: 48000,
        optional: false,
      },
      {
        kind: "settlement",
        from: "C",
        to: "B",
        amount: 36000,
        optional: false,
      },
    ]);
  });

  it("everyone settled: nothing to do", () => {
    expect(
      suggestSettlements([b("A", 0, 0), b("B", 0, 1)], { usesFund: false }),
    ).toEqual([]);
  });

  it("refuses balances that don't add up to zero", () => {
    expect(() =>
      suggestSettlements([b("A", -100, 0)], { usesFund: false }),
    ).toThrow(RangeError);
  });

  it("random households: at most n − 1 transfers, and paying them settles everyone", () => {
    let seed = 7;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed / 2 ** 31;
    };
    for (let run = 0; run < 2000; run++) {
      const n = 2 + Math.floor(random() * 7);
      const closings = Array.from(
        { length: n - 1 },
        () => Math.floor(random() * 2_000_000) - 1_000_000,
      );
      closings.push(-closings.reduce((t, x) => t + x, 0));
      const balances = closings.map((c, i) => b(`m${i}`, c, i));
      const transfers = suggestSettlements(balances, { usesFund: false });

      expect(transfers.length).toBeLessThanOrEqual(n - 1);
      const after = new Map(balances.map((x) => [x.memberId, x.closing]));
      for (const t of transfers) {
        expect(t.amount).toBeGreaterThan(0);
        after.set(
          t.from as string,
          (after.get(t.from as string) ?? 0) + t.amount,
        );
        after.set(t.to as string, (after.get(t.to as string) ?? 0) - t.amount);
      }
      expect([...after.values()].every((v) => v === 0)).toBe(true);
    }
  });
});

describe("with the fund", () => {
  it("worked example §11: C puts ৳400 into the fund; A and B may take payouts or keep credit", () => {
    expect(
      suggestSettlements(
        [b("A", 10000, 0), b("B", 180000, 1), b("C", -40000, 2)],
        { usesFund: true },
      ),
    ).toEqual([
      {
        kind: "contribution",
        from: "C",
        to: null,
        amount: 40000,
        optional: false,
      },
      {
        kind: "fund_payout",
        from: null,
        to: "A",
        amount: 10000,
        optional: true,
      },
      {
        kind: "fund_payout",
        from: null,
        to: "B",
        amount: 180000,
        optional: true,
      },
    ]);
  });
});
