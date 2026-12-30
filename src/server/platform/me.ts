import { z } from "zod";
import { phone } from "@/schemas/register";
import { invalidatePrincipals } from "@/server/auth/principal";
import { verifyPassword } from "@/server/auth/password";
import { adminDb } from "@/server/db/client";
import { ApiError } from "@/server/http";

export const myDetails = z.object({
  name: z.string().trim().min(2, "Enter your name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(254),
  phone: z.union([z.literal(""), phone]),
  password: z.string().max(200).optional(),
});

/** A signed-in person edits their own name, mobile and email. Changing how they sign in needs their password. */
export async function updateMyDetails(userId: string, input: z.output<typeof myDetails>) {
  const user = await adminDb.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, phone: true, passwordHash: true } });
  const next = { name: input.name, email: input.email, phone: input.phone || null };
  if (next.email !== user.email || next.phone !== user.phone) {
    if (!input.password || !user.passwordHash || !(await verifyPassword(user.passwordHash, input.password))) throw ApiError.badRequest("Enter your current password to change your email or mobile number");
    const taken = await adminDb.user.findFirst({ where: { id: { not: userId }, OR: [{ email: next.email }, ...(next.phone ? [{ phone: next.phone }] : [])] }, select: { id: true } });
    if (taken) throw ApiError.conflict("That email or mobile number is already used by another login");
  }
  // A changed number has not been verified yet.
  await adminDb.user.update({ where: { id: userId }, data: { ...next, ...(next.phone !== user.phone ? { phoneVerifiedAt: null } : {}) } });
  invalidatePrincipals();
}

/** Always the signed-in person's own row: callers pass the id from the session, never from the request. */
export const getMyDetails = (userId: string) => adminDb.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, email: true, phone: true } });
