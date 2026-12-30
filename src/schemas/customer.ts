import { z } from "zod";
import { DIETS } from "@/lib/customers";
import { normalizeIndianPhone } from "@/lib/phone";

const optional = (max: number) => z.string().trim().max(max).nullish().transform((v) => v || null);
const date = z.union([z.iso.date(), z.literal("")]).nullish().transform((v) => (v ? new Date(`${v}T00:00:00Z`) : null));

export const customerDetails = z.object({
  name: optional(60),
  email: z.union([z.email().max(120), z.literal("")]).nullish().transform((v) => v || null),
  diet: z.union([z.enum(Object.keys(DIETS) as [keyof typeof DIETS]), z.literal("")]).nullish().transform((v) => v || null),
  birthday: date,
  anniversary: date,
  notes: optional(500),
  whatsappOptIn: z.boolean().default(false),
});

export const newCustomer = customerDetails.extend({
  phone: z.string().trim().max(20).transform((v, ctx) => {
    const n = normalizeIndianPhone(v);
    if (!n) { ctx.addIssue({ code: "custom", message: "Enter a valid 10-digit mobile number" }); return z.NEVER; }
    return n;
  }),
});
