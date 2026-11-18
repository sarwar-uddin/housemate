import { describe, expect, it } from "vitest";
import manifest from "./manifest";

describe("web app manifest", () => {
  const m = manifest();

  it("has what Chrome needs to offer installation", () => {
    expect(m.name).toBe("Housemate");
    expect(m.start_url).toBe("/");
    expect(m.display).toBe("standalone");
    const sizes = m.icons?.map((i) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
  });

  it("includes a maskable icon so Android can crop it to its icon shape", () => {
    expect(m.icons?.some((i) => i.purpose === "maskable")).toBe(true);
  });
});
