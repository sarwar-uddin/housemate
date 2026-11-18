import { describe, expect, it } from "vitest";
import { createHouseholdSchema, inviteSchema } from "./schemas";

describe("inviteSchema", () => {
  const householdId = "5f8f5a2e-3c1b-4b8e-9f4e-2a6b1c3d4e5f";

  it("normalises the email to lower case without spaces", () => {
    const parsed = inviteSchema.parse({
      householdId,
      displayName: "  Bina ",
      email: " Bina.Rahman@Example.com ",
    });
    expect(parsed).toEqual({
      householdId,
      displayName: "Bina",
      email: "bina.rahman@example.com",
    });
  });

  it("accepts Bengali names", () => {
    expect(
      inviteSchema.safeParse({
        householdId,
        displayName: "বীণা",
        email: "bina@example.com",
      }).success,
    ).toBe(true);
  });

  it("rejects a bad email with a readable message", () => {
    const result = inviteSchema.safeParse({
      householdId,
      displayName: "Bina",
      email: "bina at gmail",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Please enter a valid email address.",
    );
  });
});

describe("createHouseholdSchema", () => {
  it("rejects empty names", () => {
    const result = createHouseholdSchema.safeParse({
      householdName: "   ",
      myName: "Anis",
    });
    expect(result.error?.issues[0]?.message).toBe("Please enter a name.");
  });
});
