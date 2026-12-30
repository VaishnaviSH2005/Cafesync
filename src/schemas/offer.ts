import { z } from "zod";

const paise = z.number().int().min(0).max(100_000_000);

export const offerInput = z
  .object({
    title: z.string().trim().min(3, "Give the offer a title").max(60),
    details: z.string().trim().max(200).nullish().transform((v) => v || null),
    type: z.enum(["PERCENT", "FLAT"]),
    value: z.number().int().min(1, "Enter the discount").max(10_000_000),
    minOrderPaise: paise.default(0),
    maxDiscountPaise: paise.nullish().transform((v) => v || null),
    startsOn: z.iso.date("Choose a start date"),
    endsOn: z.iso.date("Choose an end date"),
    isPublished: z.boolean().default(false),
  })
  .refine((v) => v.type !== "PERCENT" || v.value <= 10_000, { message: "A discount can't be more than 100%", path: ["value"] })
  .refine((v) => v.endsOn >= v.startsOn, { message: "The end date is before the start date", path: ["endsOn"] });
export type OfferInput = z.output<typeof offerInput>;
