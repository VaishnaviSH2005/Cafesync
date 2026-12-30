import { cafeSettings } from "@/lib/cafe-settings";
import { moduleOn } from "@/lib/modules";
import { db } from "@/server/db/client";
import { runWithTenant } from "@/server/db/context";
import { ApiError } from "@/server/http";
import { notify, whatsappAutomatic } from "@/server/notify";
import { signToken, verifyToken } from "@/server/security/signed";

/** WhatsApp review requests: the platform allows the feature per café, then the owner switches it on. */
export const reviewOn = (flags: unknown, settings: unknown) => moduleOn(flags, "whatsappReview") && cafeSettings(settings).whatsappReview;

const TEMPLATE = "review.request";
const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** Who to ask and what to say for a bill, or null if there is nothing to send. Tenant context required. */
export async function reviewRequest(billId: string) {
  const bill = await db.bill.findFirst({ where: { id: billId }, select: { status: true, sessionId: true, customerPhone: true, session: { select: { customer: { select: { phone: true } } } } } });
  if (!bill || bill.status !== "PAID") return null;
  const cafe = await db.cafe.findFirstOrThrow({ select: { id: true, name: true, settings: true, featureFlags: true } });
  const phone = bill.customerPhone ?? bill.session.customer?.phone;
  if (!phone || !reviewOn(cafe.featureFlags, cafe.settings)) return null;
  // The café's own Google review link if they gave one, otherwise our one-page rating form.
  const link = cafeSettings(cafe.settings).reviewUrl || `${appUrl()}/review/${signToken({ s: bill.sessionId, c: cafe.id }, 14 * 86_400)}`;
  const text = `Thank you for visiting ${cafe.name}! How was it? Please leave us a review: ${link}`;
  return { cafeId: cafe.id, cafe: cafe.name, phone, link, text };
}

/** Send the review link after a bill is paid. Never lets a messaging problem disturb the payment. */
export async function sendReviewRequest(billId: string) {
  try {
    // Without a WhatsApp gateway nothing can leave the server; the cashier's button is used instead.
    if (!whatsappAutomatic() && process.env.NODE_ENV === "production") return;
    const r = await reviewRequest(billId);
    if (!r) return;
    // One message a day per guest, however many bills they split or repeat.
    const recent = await db.notification.findFirst({
      where: { cafeId: r.cafeId, template: TEMPLATE, recipient: r.phone, createdAt: { gt: new Date(Date.now() - 24 * 3600_000) }, status: { not: "FAILED" } },
      select: { id: true },
    });
    if (recent) return;
    await notify({ channel: "WHATSAPP", template: TEMPLATE, to: r.phone, cafeId: r.cafeId, body: r.text, payload: { billId, templateParams: [r.cafe, r.link] } });
  } catch (e) {
    console.error("review request failed", e instanceof Error ? e.message : e);
  }
}

const claim = (token: string) => {
  const c = verifyToken<{ s: string; c: string }>(token);
  return c?.s && c.c ? c : null;
};

export async function reviewPage(token: string) {
  const c = claim(token);
  if (!c) return null;
  return runWithTenant({ cafeId: c.c, actorType: "customer" }, async () => {
    const visit = await db.tableSession.findFirst({ where: { id: c.s }, select: { feedback: { select: { id: true }, take: 1 } } });
    if (!visit) return null;
    const cafe = await db.cafe.findFirstOrThrow({ select: { name: true } });
    return { cafe: cafe.name, rated: visit.feedback.length > 0 };
  });
}

export async function submitReview(token: string, input: { rating: number; comment: string | null }) {
  const c = claim(token);
  if (!c) throw ApiError.notFound("This review link has expired");
  return runWithTenant({ cafeId: c.c, actorType: "customer" }, async () => {
    const visit = await db.tableSession.findFirst({ where: { id: c.s }, select: { id: true, customerId: true } });
    if (!visit) throw ApiError.notFound("We couldn't find that visit");
    if (await db.feedback.findFirst({ where: { sessionId: visit.id }, select: { id: true } })) throw ApiError.conflict("Thanks, you've already rated this visit");
    await db.feedback.create({ data: { sessionId: visit.id, customerId: visit.customerId, rating: input.rating, comment: input.comment } });
    return { ok: true };
  });
}
