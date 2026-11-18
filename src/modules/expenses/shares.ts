// Turns what was chosen in the expense form into exact shares, using the
// accounting engine's splitting rules. Pure, so the form can show a live
// preview with the very same code the server uses to save.

import {
  AllocationError,
  checkFixedAmounts,
  splitEqual,
  splitPercentage,
} from "@/domain/allocate";
import { parseTaka } from "@/domain/money";

export type SplitMethod =
  | "meal_pool"
  | "period_equal"
  | "equal"
  | "percentage"
  | "fixed_amount";

export type SplitInput =
  | { method: "meal_pool" }
  | { method: "period_equal" }
  | { method: "equal"; memberIds: string[] }
  /** typed percentages, e.g. "40" or "33.33" */
  | { method: "percentage"; percents: Record<string, string> }
  /** typed taka amounts */
  | { method: "fixed_amount"; amounts: Record<string, string> };

export type Person = { id: string; sortOrder: number };
export type Share = { memberId: string; amount: number; weight: number };
export type SharesResult =
  | { ok: true; shares: Share[] }
  | { ok: false; error: string };

/** "33.33" → 3333 basis points. Blank = 0. */
export function parsePercent(text: string): number | null {
  const s = text.trim().replace(/%$/, "").trim();
  if (s === "") return 0;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(s)) return null;
  const [whole = "0", fraction = ""] = s.split(".");
  const bp = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return bp <= 10_000 ? bp : null;
}

export function computeShares(
  amount: number,
  split: SplitInput,
  people: readonly Person[],
): SharesResult {
  const ordered = [...people].sort((a, b) => a.sortOrder - b.sortOrder);
  try {
    switch (split.method) {
      case "meal_pool":
      case "period_equal":
        return { ok: true, shares: [] };

      case "equal": {
        const chosen = ordered.filter((p) => split.memberIds.includes(p.id));
        if (chosen.length === 0)
          return {
            ok: false,
            error: "Choose at least one person to share it.",
          };
        const result = splitEqual(
          amount,
          chosen.map((p) => ({ key: p.id, order: p.sortOrder })),
        );
        return {
          ok: true,
          shares: chosen.map((p) => ({
            memberId: p.id,
            amount: result.get(p.id) ?? 0,
            weight: 1,
          })),
        };
      }

      case "percentage": {
        const rows = [];
        for (const p of ordered) {
          const bp = parsePercent(split.percents[p.id] ?? "");
          if (bp === null)
            return {
              ok: false,
              error: "Percentages are numbers like 40 or 33.33.",
            };
          if (bp > 0)
            rows.push({ key: p.id, order: p.sortOrder, basisPoints: bp });
        }
        const result = splitPercentage(amount, rows);
        return {
          ok: true,
          shares: rows.map((r) => ({
            memberId: r.key,
            amount: result.get(r.key) ?? 0,
            weight: r.basisPoints,
          })),
        };
      }

      case "fixed_amount": {
        const rows = [];
        for (const p of ordered) {
          const text = split.amounts[p.id] ?? "";
          if (text.trim() === "") continue;
          const parsed = parseTaka(text);
          if (!parsed.ok) return { ok: false, error: parsed.error };
          if (parsed.poisha > 0)
            rows.push({ key: p.id, amount: parsed.poisha });
        }
        if (rows.length === 0)
          return { ok: false, error: "Enter at least one person's share." };
        checkFixedAmounts(amount, rows);
        return {
          ok: true,
          shares: rows.map((r) => ({
            memberId: r.key,
            amount: r.amount,
            weight: r.amount,
          })),
        };
      }
    }
  } catch (error) {
    if (error instanceof AllocationError) {
      if (error.code === "FIXED_MISMATCH") {
        return {
          ok: false,
          error: "The shares must add up to the full amount.",
        };
      }
      return { ok: false, error: error.message };
    }
    throw error;
  }
}
