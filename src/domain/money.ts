/**
 * Money is a whole number of poisha (৳1 = 100 poisha). Never a float.
 * Same upper bound as the database's `poisha` domain.
 */
export const MAX_AMOUNT = 100_000_000_000; // ৳1 000 000 000

export function assertPoisha(value: number, label = "amount"): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(
      `${label} must be a whole number of poisha, got ${value}`,
    );
  }
}

/** Sum of poisha amounts, refusing anything that isn't a safe integer. */
export function sumPoisha(values: Iterable<number>): number {
  let total = 0;
  for (const value of values) {
    assertPoisha(value);
    total += value;
  }
  assertPoisha(total, "total");
  return total;
}

const BENGALI_DIGITS = "০১২৩৪৫৬৭৮৯";

export type ParseResult =
  | { ok: true; poisha: number }
  | { ok: false; error: string };

/**
 * Turns what a resident typed into poisha. Accepts "1500", "1,500.50",
 * "৳ 1,500", and Bengali digits ("১৫০০"). Rejects negatives, more than two
 * decimals, and anything over ৳1 billion.
 */
export function parseTaka(input: string): ParseResult {
  const s = input
    .trim()
    .replace(/[০-৯]/g, (d) => String(BENGALI_DIGITS.indexOf(d)))
    .replace(/^৳/, "")
    .replace(/[,\s]/g, "");

  if (s === "") return { ok: false, error: "Please enter an amount." };
  if (s.startsWith("-"))
    return { ok: false, error: "Amounts can't be negative." };
  if (/^\d*\.\d{3,}$/.test(s)) {
    return {
      ok: false,
      error: "Use at most 2 digits after the decimal point.",
    };
  }
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s) ?? /^()\.(\d{1,2})$/.exec(s);
  if (!match)
    return {
      ok: false,
      error: "Please enter an amount like 1500 or 1,500.50.",
    };

  const whole = (match[1] ?? "").replace(/^0+(?=\d)/, "");
  if (whole.length > 10)
    return { ok: false, error: "That amount is too large." };
  const poisha =
    Number(whole || "0") * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (poisha > MAX_AMOUNT)
    return { ok: false, error: "That amount is too large." };
  return { ok: true, poisha };
}

/**
 * "৳1,50,000" style: Bangladeshi grouping (last three digits, then pairs).
 * Poisha shown only when there are some. Negative amounts get a real minus sign.
 * Done by hand rather than with Intl, whose locale data differs between phones.
 */
export function formatTaka(poisha: number): string {
  assertPoisha(poisha);
  const abs = Math.abs(poisha);
  const whole = String(Math.floor(abs / 100));
  const fraction = abs % 100;
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  const grouped = rest ? `${rest},${last3}` : last3;
  const decimals = fraction ? `.${String(fraction).padStart(2, "0")}` : "";
  return `${poisha < 0 ? "−" : ""}৳${grouped}${decimals}`;
}
