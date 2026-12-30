import { randomBytes } from "node:crypto";
import { moduleOn } from "@/lib/modules";
import { db, tenantTx } from "@/server/db/client";
import { ApiError } from "@/server/http";

/**
 * Takeaway tokens: numbered slots for guests who have no table. Underneath a token IS a table, so ordering,
 * the kitchen, billing and payment all work unchanged. Staff and guests just see "Token 7" instead of "Table 7".
 * Tokens are numbered from 1001 internally so they never clash with real table numbers.
 */
export const TOKEN_BASE = 1000;
export const MAX_TOKENS = 50;
/** Staff "no table" orders use their own hidden slots (Counter 1, 2…), numbered above this, so they never mix with the guests' QR tokens. */
export const COUNTER_BASE = 2000;
const live = { deletedAt: null, kind: "TAKEAWAY" as const, number: { lte: COUNTER_BASE } };

const origin = () => (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** The address on the café's one counter QR. */
export const takeawayUrl = (slug: string) => `${origin()}/o/${slug}`;

export async function takeawayState() {
  const [cafe, tokens, busy] = await Promise.all([
    db.cafe.findFirstOrThrow({ select: { slug: true, featureFlags: true } }),
    db.table.count({ where: live }),
    db.tableSession.count({ where: { status: { not: "CLOSED" }, table: live } }),
  ]);
  return { slots: tokens, inUse: busy, url: takeawayUrl(cafe.slug), allowed: moduleOn(cafe.featureFlags, "takeaway") };
}

/** Make the café have exactly `slots` takeaway tokens (0 switches takeaway ordering off). */
export async function setTakeawaySlots(slots: number) {
  const flags = await db.cafe.findFirstOrThrow({ select: { featureFlags: true } });
  if (slots > 0 && !moduleOn(flags.featureFlags, "takeaway")) throw ApiError.forbidden("Takeaway tokens aren't switched on for your café. Ask CafeSync to allow it.");
  const current = await db.table.findMany({ where: live, orderBy: { number: "asc" }, select: { id: true, number: true } });

  if (slots > current.length) {
    const from = current.length;
    await tenantTx((tx) =>
      tx.table.createMany({
        data: Array.from({ length: slots - from }, (_, i) => ({
          number: TOKEN_BASE + from + i + 1, label: `Token ${from + i + 1}`, kind: "TAKEAWAY" as const, capacity: 1, token: randomBytes(16).toString("base64url"),
        })),
      }),
    );
  } else if (slots < current.length) {
    const drop = current.slice(slots);
    const inUse = await db.tableSession.count({ where: { status: { not: "CLOSED" }, tableId: { in: drop.map((t) => t.id) } } });
    if (inUse) throw ApiError.conflict("Some of those tokens have guests right now. Try again when they have paid.");
    // Soft delete, and change the token so a QR printed for one of them stops working.
    await tenantTx(async (tx) => {
      for (const t of drop) await tx.table.updateMany({ where: { id: t.id }, data: { deletedAt: new Date(), isActive: false, token: randomBytes(16).toString("base64url") } });
    });
  }
  return takeawayState();
}
