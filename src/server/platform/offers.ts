import { todayInIndia } from "@/lib/offers";
import { adminDb } from "@/server/db/client";

/** What guests see. Platform client with an explicit café id, like the rest of the public pages. */
export async function liveOffers(cafeId: string) {
  const today = new Date(`${todayInIndia()}T00:00:00Z`);
  const rows = await adminDb.offer.findMany({ where: { cafeId, deletedAt: null, isPublished: true, startsOn: { lte: today }, endsOn: { gte: today } }, orderBy: { endsOn: "asc" }, take: 5 });
  return rows.map((o) => ({ id: o.id, title: o.title, details: o.details, type: o.type, value: o.value, minOrderPaise: o.minOrderPaise, maxDiscountPaise: o.maxDiscountPaise, endsOn: o.endsOn.toISOString().slice(0, 10) }));
}
