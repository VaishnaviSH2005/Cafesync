import { randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { moduleOn } from "@/lib/modules";
import { db, tenantTx } from "@/server/db/client";
import { ApiError } from "@/server/http";
import { tableUrl } from "./tables";

/**
 * Room service. A room is a table underneath (kind ROOM): the guest scans the QR in the room, orders from their phone,
 * and the kitchen, bill and payment work as they do for a table. Rooms are numbered from 3001 internally so they never
 * clash with tables (1…), takeaway tokens (1001…) or counter slots (2001…); guests and staff see the room's name.
 */
export const ROOM_BASE = 3000;
export const MAX_ROOMS = 200;
const live = { deletedAt: null, kind: "ROOM" as const };

/** The platform decides which cafés have rooms. */
export async function roomsAllowed() {
  const c = await db.cafe.findFirstOrThrow({ select: { featureFlags: true } });
  return moduleOn(c.featureFlags, "rooms");
}
async function assertAllowed() {
  if (!(await roomsAllowed())) throw ApiError.forbidden("Room service isn't switched on for your café. Ask CafeOS to allow it.");
}

export const roomLabel = (raw: string) => { const n = raw.trim().replace(/\s+/g, " "); return /^\d/.test(n) ? `Room ${n}` : n; };

export async function listRooms() {
  const rooms = await db.table.findMany({ where: live, orderBy: { number: "asc" }, select: { id: true, number: true, label: true, token: true, isActive: true } });
  const busy = new Set((await db.tableSession.findMany({ where: { status: { not: "CLOSED" }, table: live }, select: { tableId: true } })).map((s) => s.tableId));
  return rooms.map((r) => ({ id: r.id, name: r.label ?? `Room ${r.number - ROOM_BASE}`, token: r.token, url: tableUrl(r.token), busy: busy.has(r.id) }));
}

/** The rooms plus a QR picture for each, for the Rooms screen. */
export async function roomsWithQr() {
  const rooms = await listRooms();
  return Promise.all(rooms.map(async (r) => ({ ...r, qr: await QRCode.toDataURL(r.url, { margin: 2, width: 480, color: { dark: "#3f0a14", light: "#ffffff" } }) })));
}

export async function addRooms(names: string[]) {
  await assertAllowed();
  const labels = [...new Set(names.map(roomLabel).filter(Boolean))];
  if (!labels.length) throw ApiError.badRequest("Enter at least one room");
  const existing = await db.table.findMany({ where: live, select: { label: true, number: true } });
  if (existing.length + labels.length > MAX_ROOMS) throw ApiError.badRequest(`You can have up to ${MAX_ROOMS} rooms`);
  const have = new Set(existing.map((r) => r.label?.toLowerCase()));
  const fresh = labels.filter((l) => !have.has(l.toLowerCase()));
  if (!fresh.length) throw ApiError.conflict("Those rooms already exist");
  const top = Math.max(ROOM_BASE, ...existing.map((r) => r.number));
  await tenantTx((tx) => tx.table.createMany({
    data: fresh.map((label, i) => ({ number: top + i + 1, label, kind: "ROOM" as const, capacity: 2, token: randomBytes(16).toString("base64url") })),
  }));
  return { added: fresh.length, skipped: labels.length - fresh.length };
}

export async function renameRoom(id: string, name: string) {
  await assertAllowed();
  const label = roomLabel(name);
  if (!label) throw ApiError.badRequest("Enter a name");
  const clash = await db.table.findFirst({ where: { ...live, label: { equals: label, mode: "insensitive" }, id: { not: id } }, select: { id: true } });
  if (clash) throw ApiError.conflict("Another room already has that name");
  const r = await db.table.updateMany({ where: { id, ...live }, data: { label } });
  if (r.count !== 1) throw ApiError.notFound("Room not found");
}

export async function deleteRoom(id: string) {
  await assertAllowed();
  const room = await db.table.findFirst({ where: { id, ...live }, select: { label: true } });
  if (!room) throw ApiError.notFound("Room not found");
  if (await db.tableSession.count({ where: { tableId: id, status: { not: "CLOSED" } } })) throw ApiError.conflict(`${room.label} has an unpaid bill right now`);
  // Soft delete, and change the token so the QR in the room stops working.
  await db.table.updateMany({ where: { id }, data: { deletedAt: new Date(), isActive: false, token: randomBytes(16).toString("base64url") } });
}
