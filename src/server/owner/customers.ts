import { toCsv } from "@/lib/csv";
import { AWAY_DAYS, DIETS, inSegment, type Segment } from "@/lib/customers";
import { db, tenantTx } from "@/server/db/client";
import { ApiError } from "@/server/http";
import type { z } from "zod";
import type { customerDetails, newCustomer } from "@/schemas/customer";

/** The café's guest phonebook: who they are, how often they come and what they've spent. */

const isoDay = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;

/** Every guest with their total spend, most frequent first. */
async function everyone() {
  const [rows, bills] = await Promise.all([
    db.customer.findMany({ orderBy: [{ visits: "desc" }, { lastVisitAt: "desc" }] }),
    db.bill.findMany({ where: { status: "PAID", session: { customerId: { not: null } } }, select: { totalPaise: true, session: { select: { customerId: true } } } }),
  ]);
  const spent = new Map<string, number>();
  for (const b of bills) spent.set(b.session.customerId!, (spent.get(b.session.customerId!) ?? 0) + b.totalPaise);
  return rows.map((c) => ({ ...c, spentPaise: spent.get(c.id) ?? 0 }));
}

export async function customerDirectory({ q, segment = "all" }: { q?: string; segment?: Segment } = {}) {
  const all = await everyone();
  const term = q?.trim().toLowerCase() ?? "";
  const digits = term.replace(/[\s-]/g, "");
  const matches = all.filter((c) => inSegment(c, segment) && (!term || c.name?.toLowerCase().includes(term) || (/^\+?\d+$/.test(digits) && c.phone.includes(digits))));
  const since = Date.now() - AWAY_DAYS * 86_400_000;
  return {
    stats: {
      total: all.length,
      repeatPercent: all.length ? Math.round((all.filter((c) => c.visits > 1).length / all.length) * 100) : 0,
      points: all.reduce((sum, c) => sum + c.loyaltyPoints, 0),
      inactive: all.filter((c) => c.lastVisitAt && c.lastVisitAt.getTime() < since).length,
    },
    matched: matches.length,
    customers: matches.slice(0, 200).map((c) => ({
      id: c.id, name: c.name, phone: c.phone, email: c.email, diet: c.diet, notes: c.notes, whatsappOptIn: c.whatsappOptIn,
      birthday: isoDay(c.birthday), anniversary: isoDay(c.anniversary),
      visits: c.visits, points: c.loyaltyPoints, spentPaise: c.spentPaise, lastVisitAt: c.lastVisitAt?.toISOString() ?? null,
    })),
  };
}

export async function addCustomer(input: z.output<typeof newCustomer>) {
  if (await db.customer.findFirst({ where: { phone: input.phone }, select: { id: true } })) throw ApiError.conflict("A guest with this mobile number is already in your list");
  return db.customer.create({ data: input, select: { id: true } });
}

export async function updateCustomer(id: string, input: z.output<typeof customerDetails>) {
  const r = await db.customer.updateMany({ where: { id }, data: input });
  if (!r.count) throw ApiError.notFound("Guest not found");
}

export async function exportCustomersCsv() {
  const rows = await everyone();
  return toCsv(
    ["Name", "Mobile", "Email", "Visits", "Spent (INR)", "Loyalty points", "Last visit", "Diet", "Birthday", "Anniversary", "WhatsApp offers", "Notes"],
    rows.map((c) => [
      c.name, c.phone.replace(/^\+91/, ""), c.email, c.visits, c.spentPaise / 100, c.loyaltyPoints, isoDay(c.lastVisitAt),
      c.diet ? DIETS[c.diet as keyof typeof DIETS] : "", isoDay(c.birthday), isoDay(c.anniversary), c.whatsappOptIn ? "Yes" : "No", c.notes,
    ]),
  );
}

/**
 * Pick up paid bills that carry a mobile number but aren't linked to a guest yet. Safe to run
 * again: a linked bill is never counted twice. No loyalty points are given after the fact.
 */
export async function syncPastBills() {
  return tenantTx(async (tx) => {
    const bills = await tx.bill.findMany({
      where: { status: "PAID", customerPhone: { not: null }, session: { customerId: null } },
      orderBy: { paidAt: "asc" },
      select: { sessionId: true, customerPhone: true, customerName: true, paidAt: true },
    });
    let added = 0;
    for (const b of bills) {
      let c = await tx.customer.findFirst({ where: { phone: b.customerPhone! }, select: { id: true, name: true, lastVisitAt: true } });
      if (!c) {
        c = await tx.customer.create({ data: { phone: b.customerPhone!, name: b.customerName }, select: { id: true, name: true, lastVisitAt: true } });
        added++;
      }
      const later = b.paidAt && (!c.lastVisitAt || b.paidAt > c.lastVisitAt);
      await tx.customer.update({ where: { id: c.id }, data: { visits: { increment: 1 }, ...(later ? { lastVisitAt: b.paidAt } : {}), ...(!c.name && b.customerName ? { name: b.customerName } : {}) } });
      await tx.tableSession.update({ where: { id: b.sessionId }, data: { customerId: c.id } });
    }
    return { bills: bills.length, added };
  });
}
