import { offerState, todayInIndia } from "@/lib/offers";
import type { OfferInput } from "@/schemas/offer";
import { db } from "@/server/db/client";
import { ApiError } from "@/server/http";

const day = (d: Date) => d.toISOString().slice(0, 10);
const date = (s: string) => new Date(`${s}T00:00:00Z`);
const row = (input: OfferInput) => ({ ...input, startsOn: date(input.startsOn), endsOn: date(input.endsOn) });

export async function listOffers() {
  const rows = await db.offer.findMany({ where: { deletedAt: null }, orderBy: [{ endsOn: "desc" }, { createdAt: "desc" }] });
  return rows.map((o) => {
    const offer = { id: o.id, title: o.title, details: o.details, type: o.type, value: o.value, minOrderPaise: o.minOrderPaise, maxDiscountPaise: o.maxDiscountPaise, startsOn: day(o.startsOn), endsOn: day(o.endsOn), isPublished: o.isPublished };
    return { ...offer, state: offerState(offer) };
  });
}

export async function createOffer(input: OfferInput) {
  if (input.endsOn < todayInIndia()) throw ApiError.badRequest("The end date has already passed");
  return db.offer.create({ data: row(input), select: { id: true } });
}

export async function updateOffer(id: string, input: OfferInput) {
  const r = await db.offer.updateMany({ where: { id, deletedAt: null }, data: row(input) });
  if (!r.count) throw ApiError.notFound("Offer not found");
}

/** Kept in the database, because past bills point at it. */
export async function removeOffer(id: string) {
  const r = await db.offer.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: new Date(), isPublished: false } });
  if (!r.count) throw ApiError.notFound("Offer not found");
}
