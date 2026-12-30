/** When an offer counts and how much it takes off. Dates are whole days in India, both ends included. */
import { discountAmount } from "@/lib/billing";

export interface OfferRule {
  type: "PERCENT" | "FLAT" | "NONE";
  value: number;
  minOrderPaise: number;
  maxDiscountPaise: number | null;
}

export const todayInIndia = (now = new Date()) => new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);

export type OfferState = "draft" | "scheduled" | "live" | "ended";
export function offerState(o: { startsOn: string; endsOn: string; isPublished: boolean }, today = todayInIndia()): OfferState {
  if (o.endsOn < today) return "ended";
  if (!o.isPublished) return "draft";
  return o.startsOn > today ? "scheduled" : "live";
}

const worth = (o: OfferRule, subtotal: number) =>
  o.type === "NONE" || subtotal < o.minOrderPaise ? 0 : discountAmount(subtotal, { type: o.type, value: o.value }, o.maxDiscountPaise);

/** The offer that saves this bill the most, if any applies. */
export function bestOffer<T extends OfferRule>(offers: T[], subtotal: number): T | null {
  return offers.reduce<T | null>((best, o) => (worth(o, subtotal) > (best ? worth(best, subtotal) : 0) ? o : best), null);
}

export const offerSummary = (o: OfferRule) =>
  [
    o.type === "PERCENT" ? `${o.value / 100}% off` : `₹${o.value / 100} off`,
    o.minOrderPaise ? `on orders over ₹${o.minOrderPaise / 100}` : "",
    o.maxDiscountPaise ? `up to ₹${o.maxDiscountPaise / 100}` : "",
  ].filter(Boolean).join(" ");

/** What the guest is shown: the offer this bill would get, and what it takes off. Same rules as the bill. */
export function offerSaving<T extends OfferRule>(offers: T[], subtotal: number) {
  const offer = bestOffer(offers, subtotal);
  return { offer, savingPaise: offer ? worth(offer, subtotal) : 0 };
}
