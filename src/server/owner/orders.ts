import { randomBytes } from "node:crypto";
import { ACTIVE_STATUSES, nextStatus, type OrderAction, type OrderStatus } from "@/lib/order-rules";
import { istDayRange, todayIST } from "@/lib/reservation-rules";
import type { PlaceOrderInput } from "@/schemas/order";
import { refreshBill } from "@/server/billing/core";
import { queueKot, tryPrint } from "@/server/billing/print";
import { closeIfCollected, paysFirst } from "@/server/billing/core";
import { isTakeawayToken, payFirstOn } from "@/server/billing/pay-first";
import { db, tenantTx, type TenantTx } from "@/server/db/client";
import { ApiError } from "@/server/http";
import { orderSelect, orderView, placeOrderCore } from "@/server/orders/core";
import { COUNTER_BASE } from "./takeaway";

const ITEM_STATUS: Record<OrderAction, "NEW" | "PREPARING" | "READY" | "SERVED" | "CANCELLED"> = {
  accept: "NEW", start: "PREPARING", ready: "READY", serve: "SERVED", cancel: "CANCELLED",
};

/** Orders for the staff screens. `active` = still being worked on; `today` = everything since midnight IST. */
export async function listOrders(opts: { scope?: "active" | "today"; status?: OrderStatus } = {}) {
  const today = istDayRange(todayIST())!;
  const rows = await db.order.findMany({
    where: {
      ...(opts.status ? { status: opts.status } : {}),
      ...(opts.scope === "today" ? { createdAt: { gte: today.from, lt: today.to } } : opts.scope === "active" || !opts.scope ? { status: opts.status ?? { in: [...ACTIVE_STATUSES] } } : {}),
    },
    orderBy: { createdAt: "asc" },
    take: 200,
    select: orderSelect,
  });
  const views = rows.map(orderView);
  // Pay-first takeaway orders wait for money, not for an "Accept": tell the board which bill to open.
  const cafe = await db.cafe.findFirstOrThrow({ select: { featureFlags: true, settings: true } });
  if (!payFirstOn(cafe.featureFlags, cafe.settings)) return views;
  const waiting = await db.order.findMany({ where: { id: { in: views.map((v) => v.id) }, status: "PENDING_CONFIRMATION" }, select: { id: true, sessionId: true, session: { select: { table: { select: { kind: true, number: true } } } } } });
  const pay = new Map(waiting.filter((o) => isTakeawayToken(o.session.table)).map((o) => [o.id, o.sessionId]));
  return views.map((v) => ({ ...v, payAt: pay.get(v.id) }));
}

/** Mobile numbers guests gave, by order id — for the staff orders screen only (guests never see each other's). */
export async function orderPhones(ids: string[]) {
  const rows = await db.order.findMany({ where: { id: { in: ids }, customerId: { not: null } }, select: { id: true, customer: { select: { phone: true } } } });
  return Object.fromEntries(rows.flatMap((r) => (r.customer ? [[r.id, r.customer.phone]] : [])));
}

export async function getOrder(id: string) {
  const o = await db.order.findUnique({ where: { id }, select: orderSelect });
  if (!o) throw ApiError.notFound("Order not found");
  return orderView(o);
}

/** Move an order along its lifecycle. The `from` status is part of the WHERE so two staff can't both win. */
export async function applyOrderAction(id: string, action: OrderAction, reason?: string) {
  await tenantTx(async (tx) => {
    const cur = await tx.order.findUnique({ where: { id }, select: { status: true, sessionId: true, session: { select: { bill: { select: { paidPaise: true } } } } } });
    if (!cur) throw ApiError.notFound("Order not found");
    const to = nextStatus(cur.status as OrderStatus, action);
    if (!to) throw ApiError.conflict(`This order is ${cur.status.replace("_", " ").toLowerCase()} and can't be moved that way`);

    if (action === "accept" && (await paysFirst(tx, cur.sessionId))) throw ApiError.conflict("Take the payment first. The order then goes to the kitchen by itself.");
    if (action === "cancel" && (cur.session.bill?.paidPaise ?? 0) > 0) throw ApiError.conflict("Money has already been taken for this order. Void the bill instead.");

    const moved = await tx.order.updateMany({
      where: { id, status: cur.status },
      data: { status: to, ...(action === "cancel" ? { cancelReason: reason ?? null } : {}) },
    });
    if (moved.count !== 1) throw ApiError.conflict("Someone else just updated this order. Please refresh.");

    if (action === "cancel") {
      // Put tracked stock back so the dish can be sold again.
      const items = await tx.orderItem.findMany({ where: { orderId: id, status: { not: "CANCELLED" } }, select: { menuItemId: true, quantity: true } });
      for (const i of items) {
        if (!i.menuItemId) continue;
        await tx.menuItem.updateMany({ where: { id: i.menuItemId, stockCount: { not: null } }, data: { stockCount: { increment: i.quantity } } });
      }
    }
    await tx.orderItem.updateMany({ where: { orderId: id, status: { not: "CANCELLED" } }, data: { status: ITEM_STATUS[action] } });
    if (action === "cancel" || action === "accept") await refreshBill(tx, cur.sessionId);
    if (action === "serve" || action === "cancel") await closeIfCollected(tx, cur.sessionId);
  });
  if (action === "accept") await tryPrint(() => queueKot(id));
  return getOrder(id);
}

/** A waiter or cashier entering an order for a table. Goes straight to the kitchen. */
export async function createStaffOrder(tableId: string | undefined, input: PlaceOrderInput, staffName: string) {
  if (tableId) {
    const table = await db.table.findFirst({ where: { id: tableId, deletedAt: null, isActive: true }, select: { id: true } });
    if (!table) throw ApiError.notFound("Table not found");
  }
  const { orderId, replay } = await tenantTx(async (tx) => placeOrderCore(tx, { tableId: tableId ?? (await counterSlot(tx)), input, source: "STAFF", autoAccept: true, placedByName: staffName }));
  if (!replay) await tryPrint(() => queueKot(orderId));
  return getOrder(orderId);
}

/**
 * An order with no table (a walk-in at the counter, a phone order): it gets the next free "Counter n" slot, which
 * works like a table (own bill, paid and closed as usual) and is free again once paid. Slots are made as needed.
 */
async function counterSlot(tx: TenantTx) {
  // One at a time per café, so two cashiers never end up on the same slot (and the same bill).
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('counter-slot'), hashtext(current_setting('app.cafe_id', true)))`;
  const where = { kind: "TAKEAWAY" as const, number: { gt: COUNTER_BASE }, deletedAt: null, isActive: true };
  const free = await tx.table.findFirst({ where: { ...where, sessions: { none: { status: { in: ["OPEN", "BILLING"] as const } } } }, orderBy: { number: "asc" }, select: { id: true } });
  if (free) return free.id;
  const top = await tx.table.aggregate({ where: { kind: "TAKEAWAY", number: { gt: COUNTER_BASE } }, _max: { number: true } });
  const number = (top._max.number ?? COUNTER_BASE) + 1;
  const made = await tx.table.create({ data: { number, label: `Counter ${number - COUNTER_BASE}`, kind: "TAKEAWAY", capacity: 1, token: randomBytes(16).toString("base64url") }, select: { id: true } });
  return made.id;
}

// ── Waiter / bill requests ──────────────────────────────────────────────────
export async function listServiceRequests() {
  const rows = await db.serviceRequest.findMany({
    where: { resolvedAt: null }, orderBy: { createdAt: "asc" }, take: 100,
    include: { table: { select: { number: true, label: true } } },
  });
  return rows.map((r) => ({ id: r.id, type: r.type, createdAt: r.createdAt.toISOString(), table: { number: r.table.number, label: r.table.label } }));
}

export async function resolveServiceRequest(id: string) {
  const r = await db.serviceRequest.updateMany({ where: { id, resolvedAt: null }, data: { resolvedAt: new Date() } });
  if (r.count !== 1) throw ApiError.notFound("Request not found or already handled");
  return { id };
}

/**
 * A cheap fingerprint of "what the staff screens show". The live stream compares it every couple of
 * seconds and only tells the browser to refresh when it changes.
 */
export async function liveVersion() {
  const [orders, latest, requests] = await Promise.all([
    db.order.count({ where: { status: { in: [...ACTIVE_STATUSES] } } }),
    db.order.aggregate({ _max: { updatedAt: true, createdAt: true } }),
    db.serviceRequest.count({ where: { resolvedAt: null } }),
  ]);
  return `${orders}:${latest._max.updatedAt?.getTime() ?? 0}:${latest._max.createdAt?.getTime() ?? 0}:${requests}`;
}
