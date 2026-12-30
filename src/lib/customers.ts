/** Guest segments, shared by the server, the screen and the tests. */
export const VIP_SPEND_PAISE = 500_000; // ₹5,000 paid in total
export const REGULAR_VISITS = 3;
export const AWAY_DAYS = 30;

export const DIETS = { VEG: "Vegetarian", NON_VEG: "Non-vegetarian", EGG: "Eggetarian", VEGAN: "Vegan", JAIN: "Jain" } as const;

export const SEGMENTS = [
  { key: "all", label: "All", hint: "Everyone in the list" },
  { key: "vip", label: "VIP spenders", hint: "Paid ₹5,000 or more in total" },
  { key: "regular", label: "Regulars", hint: "3 or more visits" },
  { key: "atRisk", label: "At risk", hint: "No visit in the last 30 days" },
  { key: "new", label: "New", hint: "Added in the last 30 days, at most one visit" },
] as const;
export type Segment = (typeof SEGMENTS)[number]["key"];

export function inSegment(c: { visits: number; spentPaise: number; lastVisitAt: Date | null; createdAt: Date }, segment: Segment, now = new Date()): boolean {
  const since = now.getTime() - AWAY_DAYS * 86_400_000;
  switch (segment) {
    case "vip": return c.spentPaise >= VIP_SPEND_PAISE;
    case "regular": return c.visits >= REGULAR_VISITS;
    case "atRisk": return !!c.lastVisitAt && c.lastVisitAt.getTime() < since;
    case "new": return c.visits <= 1 && c.createdAt.getTime() >= since;
    default: return true;
  }
}
