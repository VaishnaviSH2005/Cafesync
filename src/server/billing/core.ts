import type { PaymentMode } from "@/generated/prisma/enums";
import { computeBill, couponProblem, type BillTotals, type Discount } from "@/lib/billing";
import { cafeSettings } from "@/lib/cafe-settings";
import { bestOffer, todayInIndia } from "@/lib/offers";
import { isTakeawayToken, payFirstOn } from "@/server/billing/pay-first";
import { requireTenant } from "@/server/db/context";
import type { TenantTx } from "@/server/db/client";
import { ApiError } from "@/server/http";

/**
 * Money rules that must hold no matter who is asking — the cashier, the guest's phone or the
 * payment gateway's webhook. Every function here runs inside a tenant transaction.
 */

export const OPEN_SESSION = ["OPEN", "BILLING"] as const;

export async function nextNumber(tx: TenantTx, key: "order" | "bill"): Promise<number> {
  const { cafeId } = requireTenant();
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "Counter" ("cafeId", "key", "value") VALUES (${cafeId}::uuid, ${key}, 1)
    ON CONFLICT ("cafeId", "key") DO UPDATE SET "value" = "Counter"."value" + 1
    RETURNING "value"`;
  return rows[0].value;
}

/** Serialise everything that touches one table visit (two cashiers, a webhook and a cashier…). */
export async function lockSession(tx: TenantTx, sessionId: string) {
  await tx.$queryRaw`SELECT "id" FROM "TableSession" WHERE "id" = ${sessionId}::uuid FOR UPDATE`;
}

/** Is this a takeaway visit that pays before the kitchen starts? */
export async function paysFirst(tx: TenantTx, sessionId: string) {
  const s = await tx.tableSession.findFirst({ where: { id: sessionId }, select: { table: { select: { kind: true, number: true } } } });
  if (!s || !isTakeawayToken(s.table)) return false;
  const cafe = await tx.cafe.findFirstOrThrow({ select: { featureFlags: true, settings: true } });
  return payFirstOn(cafe.featureFlags, cafe.settings);
}

/** Items that will actually be charged for this visit. */
export async function billableItems(tx: TenantTx, sessionId: string) {
  // Waiting orders aren't charged, except when paying is what releases them to the kitchen.
  const unbilled = (await paysFirst(tx, sessionId)) ? ["CANCELLED" as const] : ["CANCELLED" as const, "PENDING_CONFIRMATION" as const];
  return tx.orderItem.findMany({
    where: { status: { not: "CANCELLED" }, order: { sessionId, status: { notIn: unbilled } } },
    orderBy: { createdAt: "asc" },
    include: { modifiers: { select: { nameSnapshot: true } }, order: { select: { orderNo: true, id: true } } },
  });
}

export interface BillOptions {
  discountType?: "NONE" | "PERCENT" | "FLAT";
  /** Basis points for PERCENT, paise for FLAT. */
  discountValue?: number;
  /** "" removes the coupon; undefined keeps whatever is on the bill. */
  couponCode?: string;
  tipPaise?: number;
  serviceChargeWaived?: boolean;
  customerName?: string | null;
  customerPhone?: string | null;
}

/** Work out the numbers for a visit without writing anything. */
export async function priceSession(tx: TenantTx, sessionId: string, opts: BillOptions = {}) {
  const [cafe, bill, items] = [
    await tx.cafe.findFirstOrThrow({ select: { gstInclusive: true, serviceChargeBps: true } }),
    await tx.bill.findFirst({ where: { sessionId }, include: { coupon: true } }),
    await billableItems(tx, sessionId),
  ];
  const tipPaise = opts.tipPaise ?? bill?.tipPaise ?? 0;
  const waived = opts.serviceChargeWaived ?? bill?.serviceChargeWaived ?? false;
  const subtotal = items.reduce((s, i) => s + i.lineTotalPaise, 0);

  let coupon = bill?.coupon ?? null;
  if (opts.couponCode !== undefined) {
    const code = opts.couponCode.trim().toUpperCase();
    coupon = code ? await tx.coupon.findFirst({ where: { code, deletedAt: null } }) : null;
    if (code && !coupon) throw ApiError.badRequest("That coupon code doesn't exist");
    if (coupon) {
      const problem = couponProblem(coupon, subtotal);
      if (problem) throw ApiError.conflict(problem);
    }
  }

  // What the counter chose: a coupon, or a discount typed in. A published offer fills in only when there is neither.
  const typed = opts.discountType ?? (bill?.offerId ? "NONE" : (bill?.discountType ?? "NONE"));
  const offer = !coupon && typed === "NONE" ? await offerFor(tx, subtotal, bill?.offerId) : null;
  const discountType = coupon ? coupon.type : (offer?.type ?? typed);
  const discountValue = coupon ? coupon.value : (offer?.value ?? opts.discountValue ?? bill?.discountValue ?? 0);
  // A coupon below its minimum (items were removed after applying it) simply stops discounting.
  const couponStillOk = !coupon || subtotal >= coupon.minOrderPaise;
  const discount: Discount = !couponStillOk || discountType === "NONE" ? { type: "NONE" } : { type: discountType, value: discountValue };

  const totals = computeBill({
    lines: items.map((i) => ({ lineTotalPaise: i.lineTotalPaise, taxBps: i.taxBps })),
    gstInclusive: cafe.gstInclusive,
    serviceChargeBps: waived ? 0 : cafe.serviceChargeBps,
    discount,
    maxDiscountPaise: (coupon ?? offer)?.maxDiscountPaise,
    tipPaise,
  });
  return { bill, items, coupon, offer, totals, discountType: discount.type, discountValue: discount.type === "NONE" ? 0 : discountValue, waived };
}

/** The best offer running today. One already on the bill is still honoured after its last day. */
async function offerFor(tx: TenantTx, subtotal: number, onBill?: string | null) {
  const today = new Date(`${todayInIndia()}T00:00:00Z`);
  const offers = await tx.offer.findMany({
    where: { deletedAt: null, isPublished: true, OR: [{ startsOn: { lte: today }, endsOn: { gte: today } }, ...(onBill ? [{ id: onBill }] : [])] },
  });
  return bestOffer(offers, subtotal);
}

const columns = (t: BillTotals) => ({
  subtotalPaise: t.subtotalPaise, discountPaise: t.discountPaise, serviceChargePaise: t.serviceChargePaise, cgstPaise: t.cgstPaise,
  sgstPaise: t.sgstPaise, roundOffPaise: t.roundOffPaise, tipPaise: t.tipPaise, totalPaise: t.totalPaise, taxBreakup: t.taxBreakup as object,
});

/** Create or refresh the bill for a visit. Raising a bill stops new orders for the table. */
export async function saveBillCore(tx: TenantTx, sessionId: string, opts: BillOptions = {}) {
  await lockSession(tx, sessionId);
  const session = await tx.tableSession.findFirst({ where: { id: sessionId }, select: { id: true, status: true, tableId: true } });
  if (!session) throw ApiError.notFound("Table visit not found");
  if (session.status === "CLOSED") throw ApiError.conflict("This visit is already closed");
  const waiting = await tx.order.count({ where: { sessionId, status: "PENDING_CONFIRMATION" } });
  if (waiting && !(await paysFirst(tx, sessionId))) throw ApiError.conflict("Accept or cancel the orders still waiting for confirmation first");

  const p = await priceSession(tx, sessionId, opts);
  if (p.items.length === 0) throw ApiError.conflict("There is nothing to bill on this table");
  if (p.bill && p.bill.paidPaise > p.totals.totalPaise) throw ApiError.conflict("More has already been paid than this new total");

  const data = {
    ...columns(p.totals),
    discountType: p.discountType,
    discountValue: p.discountValue,
    couponId: p.coupon?.id ?? null,
    offerId: p.offer?.id ?? null,
    serviceChargeWaived: p.waived,
    ...(opts.customerName !== undefined ? { customerName: opts.customerName } : {}),
    ...(opts.customerPhone !== undefined ? { customerPhone: opts.customerPhone } : {}),
  };
  const bill = p.bill
    ? await tx.bill.update({ where: { id: p.bill.id }, data })
    : await tx.bill.create({ data: { ...data, sessionId, billNo: await nextNumber(tx, "bill") } });

  await tx.tableSession.update({ where: { id: sessionId }, data: { status: "BILLING" } });
  await tx.table.update({ where: { id: session.tableId }, data: { status: "AWAITING_BILL" } });
  return bill;
}

/** After items change, keep an existing (unpaid) bill in step with them. */
export async function refreshBill(tx: TenantTx, sessionId: string) {
  const bill = await tx.bill.findFirst({ where: { sessionId } });
  if (!bill) return;
  const p = await priceSession(tx, sessionId);
  if (p.items.length === 0) {
    await tx.bill.delete({ where: { id: bill.id } });
    await tx.tableSession.update({ where: { id: sessionId }, data: { status: "OPEN" } });
    return;
  }
  await tx.bill.update({ where: { id: bill.id }, data: { ...columns(p.totals), discountType: p.discountType, discountValue: p.discountValue, offerId: p.offer?.id ?? null } });
}

/** Close the visit: the table is free again and the next scan starts a fresh bill. */
export async function closeSession(tx: TenantTx, sessionId: string) {
  const s = await tx.tableSession.update({ where: { id: sessionId }, data: { status: "CLOSED", closedAt: new Date() }, select: { tableId: true } });
  await tx.table.update({ where: { id: s.tableId }, data: { status: "FREE", heldUntil: null } }); // a takeaway token is free for the next guest at once
  await tx.serviceRequest.updateMany({ where: { tableId: s.tableId, resolvedAt: null }, data: { resolvedAt: new Date() } });
}

/** Returns the orders that payment has just sent to the kitchen (pay-first takeaway). */
async function settle(tx: TenantTx, billId: string): Promise<string[]> {
  const bill = await tx.bill.findFirstOrThrow({ where: { id: billId } });
  await tx.bill.update({ where: { id: billId }, data: { status: "PAID", paidAt: new Date() } });
  if (bill.couponId) await tx.coupon.update({ where: { id: bill.couponId }, data: { usedCount: { increment: 1 } } });

  // The number the cashier typed wins; otherwise whoever ordered from their phone.
  const session = await tx.tableSession.findFirstOrThrow({ where: { id: bill.sessionId }, select: { customerId: true } });
  let customerId = session.customerId;
  if (bill.customerPhone) {
    const known = await tx.customer.findFirst({ where: { phone: bill.customerPhone }, select: { id: true } });
    customerId = known?.id ?? (await tx.customer.create({ data: { phone: bill.customerPhone, name: bill.customerName }, select: { id: true } })).id;
    await tx.tableSession.update({ where: { id: bill.sessionId }, data: { customerId } });
  }
  if (customerId) {
    const cafe = await tx.cafe.findFirstOrThrow({ select: { settings: true } });
    const points = Math.floor(bill.totalPaise / 10_000) * cafeSettings(cafe.settings).billing.pointsPer100;
    await tx.customer.update({ where: { id: customerId }, data: { visits: { increment: 1 }, loyaltyPoints: { increment: points }, lastVisitAt: new Date(), ...(bill.customerName ? { name: bill.customerName } : {}) } });
  }
  if (await paysFirst(tx, bill.sessionId)) {
    const waiting = await tx.order.findMany({ where: { sessionId: bill.sessionId, status: "PENDING_CONFIRMATION" }, select: { id: true } });
    const ids = waiting.map((o) => o.id);
    await tx.order.updateMany({ where: { id: { in: ids } }, data: { status: "NEW" } });
    await tx.orderItem.updateMany({ where: { orderId: { in: ids }, status: { not: "CANCELLED" } }, data: { status: "NEW" } });
    // The token stays theirs until the food is handed over (see closeIfCollected).
    if (await unserved(tx, bill.sessionId)) return ids;
  }
  await closeSession(tx, bill.sessionId);
  return [];
}

const unserved = (tx: TenantTx, sessionId: string) => tx.order.count({ where: { sessionId, status: { notIn: ["SERVED", "CANCELLED"] } } });

/** A paid takeaway visit closes, freeing its token, once everything has been handed over. */
export async function closeIfCollected(tx: TenantTx, sessionId: string) {
  const s = await tx.tableSession.findFirst({ where: { id: sessionId, status: { not: "CLOSED" } }, select: { bill: { select: { status: true } } } });
  if (s?.bill?.status === "PAID" && !(await unserved(tx, sessionId))) await closeSession(tx, sessionId);
}

export interface PaymentInput {
  mode: PaymentMode;
  amountPaise: number;
  idempotencyKey?: string;
  reference?: string | null;
  meta?: Record<string, unknown>;
}

/** Record money received against a bill; the visit closes by itself once the total is covered. */
export async function recordPayment(tx: TenantTx, billId: string, input: PaymentInput) {
  const found = await tx.bill.findFirst({ where: { id: billId }, select: { sessionId: true } });
  if (!found) throw ApiError.notFound("Bill not found");
  await lockSession(tx, found.sessionId);
  const bill = await tx.bill.findFirstOrThrow({ where: { id: billId } });

  if (input.idempotencyKey) {
    const prior = await tx.payment.findFirst({ where: { idempotencyKey: input.idempotencyKey } });
    if (prior) return { replay: true, billId, status: bill.status, paidPaise: bill.paidPaise, duePaise: Math.max(0, bill.totalPaise - bill.paidPaise) };
  }
  if (bill.status !== "OPEN") throw ApiError.conflict(bill.status === "PAID" ? "This bill is already paid" : "This bill was voided");

  const due = bill.totalPaise - bill.paidPaise;
  if (due > 0) {
    if (input.amountPaise <= 0) throw ApiError.badRequest("Enter the amount received");
    if (input.amountPaise > due) throw ApiError.conflict(`Only ₹${(due / 100).toFixed(2)} is due on this bill`);
    await tx.payment.create({
      data: {
        billId, mode: input.mode, status: "SUCCEEDED", amountPaise: input.amountPaise,
        idempotencyKey: input.idempotencyKey ?? null, providerRef: null, meta: { ...input.meta, reference: input.reference ?? undefined },
      },
    });
  }
  const paid = bill.paidPaise + Math.max(0, Math.min(input.amountPaise, due));
  await tx.bill.update({ where: { id: billId }, data: { paidPaise: paid } });
  const done = paid >= bill.totalPaise;
  const released = done ? await settle(tx, billId) : [];
  return { released, replay: false, billId, status: done ? ("PAID" as const) : ("OPEN" as const), paidPaise: paid, duePaise: Math.max(0, bill.totalPaise - paid) };
}

/**
 * The gateway confirms an online payment we started earlier (stored as a PENDING payment).
 * Safe to call any number of times: the checkout callback and the webhook both land here.
 */
export async function confirmOnlinePayment(tx: TenantTx, gatewayOrderId: string, gatewayPaymentId: string) {
  const pending = await tx.payment.findFirst({ where: { providerRef: gatewayOrderId }, select: { id: true, billId: true, bill: { select: { sessionId: true } } } });
  if (!pending) return { matched: false as const };
  await lockSession(tx, pending.bill.sessionId);
  const payment = await tx.payment.findFirstOrThrow({ where: { id: pending.id } });
  if (payment.status === "SUCCEEDED") return { matched: true as const, replay: true, billId: payment.billId };

  const bill = await tx.bill.findFirstOrThrow({ where: { id: payment.billId } });
  const overpaid = bill.status !== "OPEN" || bill.paidPaise + payment.amountPaise > bill.totalPaise;
  await tx.payment.update({ where: { id: payment.id }, data: { status: "SUCCEEDED", meta: { gatewayPaymentId, ...(overpaid ? { overpaid: true } : {}) } } });
  let released: string[] = [];
  if (bill.status === "OPEN") {
    const paid = bill.paidPaise + payment.amountPaise;
    await tx.bill.update({ where: { id: bill.id }, data: { paidPaise: paid } });
    if (paid >= bill.totalPaise) released = await settle(tx, bill.id);
  }
  return { matched: true as const, replay: false, billId: bill.id, overpaid, released };
}
