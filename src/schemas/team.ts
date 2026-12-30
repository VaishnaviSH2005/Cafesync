import { z } from "zod";
import { optionalPhone } from "@/schemas/billing";
import { PERMISSIONS } from "@/server/auth/permissions";

const text = (max: number) => z.string().trim().max(max);

export const staffInput = z.object({
  name: text(60).min(2, "Enter their name"),
  email: z.email("Enter a valid email").trim().toLowerCase().max(120),
  phone: optionalPhone,
  role: z.enum(["MANAGER", "STAFF"]).default("STAFF"),
  preset: z.enum(["CASHIER", "WAITER", "KITCHEN", "CUSTOM"]).default("WAITER"),
  permissions: z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length).default([]),
  /** Left out: a temporary password is made up. */
  password: z.string().min(8, "Use at least 8 characters").max(200).optional(),
});
export type StaffInput = z.output<typeof staffInput>;

export const staffPatch = z.object({
  name: text(60).min(2).optional(),
  /** The owner can change someone's sign-in address and set their password directly. */
  email: z.email("Enter a valid email").trim().toLowerCase().max(120).optional(),
  password: z.string().min(8, "Use at least 8 characters").max(200).optional(),
  role: z.enum(["MANAGER", "STAFF"]).optional(),
  preset: z.enum(["CASHIER", "WAITER", "KITCHEN", "CUSTOM"]).optional(),
  permissions: z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length).optional(),
  isActive: z.boolean().optional(),
});
export type StaffPatch = z.output<typeof staffPatch>;

export const newCafeInput = z.object({
  name: text(80).min(2, "Enter the café's name"),
  locality: text(80).min(2, "Enter the area"),
  ownerName: text(60).min(2, "Enter the owner's name"),
  email: z.email("Enter a valid email").trim().toLowerCase().max(120),
  phone: optionalPhone.transform((v) => v ?? null),
  tables: z.coerce.number().int().min(0).max(100).default(0),
});

export const passwordChange = z.object({ current: z.string().min(1).max(200), next: z.string().min(8, "Use at least 8 characters").max(200) });

export const shiftInput = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), openingCashPaise: z.number().int().min(0).max(100_000_000).default(0) }),
  z.object({ action: z.literal("end"), closingCashPaise: z.number().int().min(0).max(100_000_000).optional(), note: text(200).optional() }),
]);

export const ticketInput = z.object({ subject: text(100).min(3, "Add a subject"), body: text(2000).min(3, "Describe the problem") });
export const ticketReply = z.object({ body: text(2000).min(1), status: z.enum(["OPEN", "PENDING", "RESOLVED", "CLOSED"]).optional() });
export const feedbackInput = z.object({ visitId: z.uuid(), rating: z.number().int().min(1).max(5), comment: text(500).optional().transform((v) => v || null) });
export const feedbackReply = z.object({ reply: text(500).min(1) });

export const planInput = z.object({
  code: text(20).min(2).regex(/^[A-Z0-9_]+$/, "Capital letters, numbers and _ only"),
  name: text(40).min(2),
  pricePaise: z.number().int().min(0).max(100_000_000),
  intervalDays: z.number().int().min(1).max(730),
  trialDays: z.number().int().min(0).max(365).default(0),
  maxTables: z.number().int().min(1).max(1000),
  maxStaff: z.number().int().min(0).max(500).default(0), // no longer enforced
  maxMenuItems: z.number().int().min(1).max(10_000),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(100).default(0),
});

export const subscriptionInput = z.object({
  planId: z.uuid(),
  days: z.number().int().min(1).max(1095),
  graceDays: z.number().int().min(0).max(90).default(3),
  /** Raise an invoice for this period. */
  invoice: z.boolean().default(true),
});

export const invoiceAction = z.object({ action: z.enum(["paid", "void"]) });
/** `upiPayments` is the paid UPI add-on; `invoice` (only when switching it on) also raises the add-on's invoice. */
export const flagsInput = z.object({ onlinePayments: z.boolean(), reservations: z.boolean(), ordering: z.boolean(), upiPayments: z.boolean(), guestPhone: z.boolean(), rooms: z.boolean(), takeaway: z.boolean(), whatsappReview: z.boolean(), payFirst: z.boolean(), reports: z.boolean(), customers: z.boolean(), invoice: z.boolean(), googleReview: z.boolean(),
  /** The café's Google Maps review link; "" removes it. */
  googleReviewUrl: z.string().trim().max(300).regex(/^$|^https:\/\/((www\.|search\.|maps\.)?google\.[a-z.]+|g\.page|g\.co|maps\.app\.goo\.gl)\/\S+$/, "Paste the review link from Google Maps"),
}).partial();
export const announcementInput = z.object({
  title: text(100).min(3),
  body: text(1000).min(3),
  expiresOn: z.iso.date().nullish(),
  plans: z.array(text(20)).max(10).default([]),
});
export const platformSettingsInput = z.object({
  name: text(60).min(2),
  supportEmail: z.union([z.email(), z.literal("")]),
  supportPhone: text(20),
  gstin: text(15),
  invoiceTaxBps: z.number().int().min(0).max(2800),
  signupsOpen: z.boolean().default(true),
  signupsClosedMessage: text(200).default(""),
});
export type PlatformSettings = z.output<typeof platformSettingsInput>;
