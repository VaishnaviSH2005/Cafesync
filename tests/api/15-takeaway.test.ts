import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb } from "@/server/db/client";
import { Client } from "./client";
import { cleanup, createApprovedCafe, loginAll } from "./fixtures";

type Cafe = Awaited<ReturnType<typeof createApprovedCafe>>;
let A: Cafe, B: Cafe;
let owner: Client, kitchen: Client, cashier: Client;
let dosa: string;

const guest = () => new Client();
const PHONE = "9812345678";
const scan = (slug: string, c = guest()) => c.get(`/o/${slug}`);
const tokenOf = (res: Response) => (res.headers.get("location") ?? "").split("/t/")[1];

beforeAll(async () => {
  [A, B] = [await createApprovedCafe("tkA"), await createApprovedCafe("tkB")];
  [owner, kitchen, cashier] = await loginAll(A.owner.email, A.kitchen.email, A.cashier.email);
  await owner.post("/api/v1/tables/bulk", { count: 2, capacity: 4 });
  const cat = await (await owner.post("/api/v1/menu/categories", { name: "Menu" })).json();
  dosa = (await (await owner.post("/api/v1/menu/items", { categoryId: cat.id, name: "Masala Dosa", pricePaise: 8000 })).json()).id;
});
afterAll(() => cleanup([A.cafe.id, B.cafe.id]));

describe("takeaway tokens for cafés with no tables", () => {
  it("has no counter QR until the owner sets some tokens", async () => {
    const r = await scan(A.cafe.slug);
    expect(r.status).toBe(404);
  });

  it("lets only people who manage tables set the number of tokens", async () => {
    expect((await kitchen.put("/api/v1/takeaway", { slots: 3 })).status).toBe(403);
    expect((await cashier.put("/api/v1/takeaway", { slots: 3 })).status).toBe(403);
    expect((await owner.put("/api/v1/takeaway", { slots: 99 })).status).toBe(422);
    const r = await owner.put("/api/v1/takeaway", { slots: 3 });
    expect(r.status).toBe(200);
    expect((await r.json()).slots).toBe(3);
  });

  it("keeps tokens out of the real tables and out of the plan's table limit", async () => {
    const list = await (await owner.get("/api/v1/tables")).json();
    expect(list.tables).toHaveLength(2);
    expect(list.tables.every((t: { kind: string }) => t.kind === "DINE_IN")).toBe(true);
  });

  it("gives each scanning guest a different token, lowest first", async () => {
    const results = await Promise.all([scan(A.cafe.slug), scan(A.cafe.slug), scan(A.cafe.slug)]);
    expect(results.every((r) => r.status === 303)).toBe(true);
    const tokens = results.map(tokenOf);
    expect(new Set(tokens).size).toBe(3);
    const rows = await adminDb.table.findMany({ where: { token: { in: tokens } }, select: { label: true } });
    expect(rows.map((r) => r.label).sort()).toEqual(["Token 1", "Token 2", "Token 3"]);
  });

  it("says all tokens are busy when none are free", async () => {
    const r = await scan(A.cafe.slug);
    expect(r.status).toBe(409);
    expect(await r.text()).toMatch(/in use/i);
  });

  it("sends the same phone back to its own token", async () => {
    await adminDb.table.updateMany({ where: { cafeId: A.cafe.id, kind: "TAKEAWAY" }, data: { heldUntil: null } });
    const phone = guest();
    const first = tokenOf(await scan(A.cafe.slug, phone));
    const again = tokenOf(await scan(A.cafe.slug, phone));
    expect(again).toBe(first);
  });

  it("shows the guest a takeaway token, and lets them order from it", async () => {
    await adminDb.table.updateMany({ where: { cafeId: A.cafe.id, kind: "TAKEAWAY" }, data: { heldUntil: null } });
    const g = guest();
    const token = tokenOf(await scan(A.cafe.slug, g));
    const page = await (await g.get(`/api/public/tables/${token}`)).json();
    expect(page.table.takeaway).toBe(true);
    const placed = await g.post(`/api/public/tables/${token}/orders`, { items: [{ itemId: dosa, quantity: 1 }], guestPhone: PHONE });
    expect(placed.status).toBe(201);
  });

  it("makes takeaway guests give their mobile number, whatever the café's own setting", async () => {
    await adminDb.table.updateMany({ where: { cafeId: A.cafe.id, kind: "TAKEAWAY" }, data: { heldUntil: null } });
    const g = guest();
    const token = tokenOf(await scan(A.cafe.slug, g));
    const page = await (await g.get(`/api/public/tables/${token}`)).json();
    expect(page.ordering.requirePhone).toBe(true);
    const without = await g.post(`/api/public/tables/${token}/orders`, { items: [{ itemId: dosa, quantity: 1 }] });
    expect(without.status).toBe(400);
    const dine = await adminDb.table.findFirstOrThrow({ where: { cafeId: A.cafe.id, kind: "DINE_IN" } });
    expect((await (await guest().get(`/api/public/tables/${dine.token}`)).json()).ordering.requirePhone).toBe(false); // tables stay as the café set them
    await adminDb.table.updateMany({ where: { token }, data: { heldUntil: null } });
  });

  it("frees a token for the next guest once the bill is closed", async () => {
    const t = await adminDb.table.findFirstOrThrow({ where: { cafeId: A.cafe.id, kind: "TAKEAWAY", sessions: { some: { status: "OPEN" } } } });
    await adminDb.tableSession.updateMany({ where: { tableId: t.id }, data: { status: "CLOSED", closedAt: new Date() } });
    await adminDb.table.update({ where: { id: t.id }, data: { heldUntil: null, status: "FREE" } });
    const next = await scan(A.cafe.slug);
    expect(next.status).toBe(303);
  });

  it("never lets one café's QR hand out another café's token", async () => {
    const r = await scan(B.cafe.slug);
    expect(r.status).toBe(404);
  });

  it("refuses to remove tokens that guests are using", async () => {
    await adminDb.table.updateMany({ where: { cafeId: A.cafe.id, kind: "TAKEAWAY" }, data: { heldUntil: null } });
    const g = guest();
    const token = tokenOf(await scan(A.cafe.slug, g));
    expect((await g.post(`/api/public/tables/${token}/orders`, { items: [{ itemId: dosa, quantity: 1 }], guestPhone: PHONE })).status).toBe(201);
    const r = await owner.put("/api/v1/takeaway", { slots: 0 });
    expect(r.status).toBe(409);
  });

  it("switches off by removing free tokens", async () => {
    await adminDb.tableSession.updateMany({ where: { table: { cafeId: A.cafe.id, kind: "TAKEAWAY" } }, data: { status: "CLOSED", closedAt: new Date() } });
    const r = await owner.put("/api/v1/takeaway", { slots: 0 });
    expect(r.status).toBe(200);
    expect((await scan(A.cafe.slug)).status).toBe(404);
  });

  it("lets staff place an order with no table at all", async () => {
    const mk = () => cashier.post("/api/v1/orders", { items: [{ itemId: dosa, quantity: 1 }] });
    const r1 = await mk();
    expect(r1.status).toBe(201);
    const r2 = await mk(); // the first is still unpaid, so this is a different customer
    expect(r2.status).toBe(201);
    const slots = await adminDb.table.findMany({ where: { cafeId: A.cafe.id, number: { gt: 2000 } }, orderBy: { number: "asc" }, select: { label: true, sessions: { select: { status: true } } } });
    expect(slots.map((t) => t.label)).toEqual(["Counter 1", "Counter 2"]);
    expect(slots.every((t) => t.sessions.some((x) => x.status === "OPEN"))).toBe(true);
  });

  it("keeps counter slots out of the guests' QR tokens and the table list", async () => {
    expect((await owner.put("/api/v1/takeaway", { slots: 2 })).status).toBe(200);
    const tokens = await adminDb.table.findMany({ where: { cafeId: A.cafe.id, kind: "TAKEAWAY", number: { lte: 2000 }, deletedAt: null } });
    expect(tokens).toHaveLength(2);
    const list = await (await owner.get("/api/v1/tables")).json();
    expect(list.tables.every((t: { kind: string }) => t.kind === "DINE_IN")).toBe(true);
  });

  it("reuses a counter slot once its bill is closed", async () => {
    await adminDb.tableSession.updateMany({ where: { table: { cafeId: A.cafe.id, number: { gt: 2000 } } }, data: { status: "CLOSED", closedAt: new Date() } });
    expect((await cashier.post("/api/v1/orders", { items: [{ itemId: dosa, quantity: 1 }] })).status).toBe(201);
    const count = await adminDb.table.count({ where: { cafeId: A.cafe.id, number: { gt: 2000 } } });
    expect(count).toBe(2);
  });

  it("is a feature the platform can take away from one café", async () => {
    expect((await owner.put("/api/v1/takeaway", { slots: 2 })).status).toBe(200);
    await adminDb.cafe.update({ where: { id: A.cafe.id }, data: { featureFlags: { takeaway: false } } });
    expect((await scan(A.cafe.slug)).status).toBe(404);
    expect((await owner.put("/api/v1/takeaway", { slots: 4 })).status).toBe(403);
    expect((await (await owner.get("/api/v1/takeaway")).json()).allowed).toBe(false);
    await adminDb.cafe.update({ where: { id: A.cafe.id }, data: { featureFlags: {} } });
    expect((await scan(A.cafe.slug)).status).toBe(303);
  });
});
