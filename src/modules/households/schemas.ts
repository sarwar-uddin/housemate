import { z } from "zod";

const name = z
  .string()
  .trim()
  .min(1, "Please enter a name.")
  .max(80, "That name is too long (80 characters at most).");

export const createHouseholdSchema = z.object({
  householdName: name,
  myName: name,
});

export const inviteSchema = z.object({
  householdId: z.uuid(),
  displayName: name,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Please enter a valid email address.")),
});

export const idSchema = z.uuid();

export const roleSchema = z.object({
  memberId: z.uuid(),
  role: z.enum(["admin", "member"]),
});
