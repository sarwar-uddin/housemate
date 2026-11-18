import { describe, expect, it } from "vitest";
import { isDark } from "./theme";

describe("isDark", () => {
  it("follows the phone's setting when the preference is system", () => {
    expect(isDark("system", true)).toBe(true);
    expect(isDark("system", false)).toBe(false);
  });
  it("an explicit choice wins over the phone's setting", () => {
    expect(isDark("light", true)).toBe(false);
    expect(isDark("dark", false)).toBe(true);
  });
});
