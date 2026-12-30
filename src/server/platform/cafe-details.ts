import { z } from "zod";
import { FSSAI_RE, GSTIN_RE, PAN_RE, PINCODE_RE, phone } from "@/schemas/register";
import { invalidatePrincipals } from "@/server/auth/principal";
import { adminDb } from "@/server/db/client";
import { ApiError } from "@/server/http";
import { writeAudit } from "./audit";
import type { Actor } from "./cafes";

const text = (max: number) => z.string().trim().max(max);
/** An empty box clears the value; anything typed must be valid. */
const optional = (re: RegExp, message: string) => z.string().trim().toUpperCase().refine((v) => v === "" || re.test(v), message);

export const cafeDetails = z.object({
  name: text(80).min(2, "Enter the café's name"),
  tagline: text(120),
  addressLine: text(200).min(3, "Enter the street address"),
  locality: text(80).min(2, "Enter the area"),
  landmark: text(100),
  city: text(60).min(2, "Enter the city"),
  pincode: z.string().trim().regex(PINCODE_RE, "Enter a Davangere-area PIN code (starts with 577)"),
  cafePhone: phone,
  cafeEmail: z.union([z.literal(""), z.string().trim().toLowerCase().email("Enter a valid café email")]),
  fssai: optional(FSSAI_RE, "FSSAI licence number is 14 digits"),
  gstin: optional(GSTIN_RE, "That doesn't look like a valid GSTIN"),
  pan: optional(PAN_RE, "PAN looks like ABCDE1234F"),
  ownerName: text(80).min(2, "Enter the owner's name"),
  ownerEmail: z.string().trim().toLowerCase().email("Enter a valid owner email"),
  ownerPhone: phone,
});

/** The platform admin corrects a café's details and its owner's sign-in. */
export async function updateCafeDetails(cafeId: string, input: z.output<typeof cafeDetails>, actor: Actor) {
  const cafe = await adminDb.cafe.findFirst({ where: { id: cafeId, deletedAt: null }, select: { phones: true, users: { where: { role: "OWNER", deletedAt: null }, take: 1, select: { id: true, phone: true, email: true } } } });
  if (!cafe) throw ApiError.notFound("Café not found");
  const owner = cafe.users[0];
  if (owner) {
    const taken = await adminDb.user.findFirst({ where: { id: { not: owner.id }, OR: [{ email: input.ownerEmail }, { phone: input.ownerPhone }] }, select: { id: true } });
    if (taken) throw ApiError.conflict("That owner email or mobile number is already used by another login");
  }
  const { ownerName, ownerEmail, ownerPhone, cafePhone, cafeEmail, ...rest } = input;
  await adminDb.$transaction(async (tx) => {
    await tx.cafe.update({
      where: { id: cafeId },
      data: {
        ...rest, tagline: rest.tagline || null, landmark: rest.landmark || null, fssai: rest.fssai || null, gstin: rest.gstin || null, pan: rest.pan || null,
        email: cafeEmail || null, phones: [cafePhone, ...cafe.phones.slice(1)],
      },
    });
    if (owner) await tx.user.update({ where: { id: owner.id }, data: { name: ownerName, email: ownerEmail, phone: ownerPhone, ...(ownerPhone !== owner.phone ? { phoneVerifiedAt: null } : {}) } });
    await writeAudit({ action: "cafe.edit", actorId: actor.userId, actorRole: actor.role, cafeId, entity: "Cafe", entityId: cafeId, meta: { ownerLoginChanged: !!owner && (owner.email !== ownerEmail || owner.phone !== ownerPhone) }, ip: actor.ip, userAgent: actor.userAgent }, tx);
  });
  invalidatePrincipals();
}
