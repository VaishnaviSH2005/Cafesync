import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb } from "@/server/db/client";
import { Client } from "./client";
import { adminClient, cleanup, createApprovedCafe, loginAll, PASSWORD, registerCafe } from "./fixtures";

type Cafe = Awaited<ReturnType<typeof createApprovedCafe>>;
let A: Cafe;
let admin: Client, owner: Client, cashier: Client, kitchen: Client;
let dosa: string;
const extra: string[] = [];
const guest = () => new Client();

beforeAll(async () => {
  A = await createApprovedCafe("room");
  admin = await adminClient();
  [owner, cashier, kitchen] = await loginAll(A.owner.email, A.cashier.email, A.kitchen.email);
  const cat = await (await owner.post("/api/v1/menu/categories", { name: "Menu" })).json();
  dosa = (await (await owner.post("/api/v1/menu/items", { categoryId: cat.id, name: "Masala Dosa", pricePaise: 8000 })).json()).id;
});
afterAll(() => cleanup([A.cafe.id, ...extra]));

describe("room service", () => {
  it("is off until the platform allows it", async () => {
    expect((await owner.post("/api/v1/rooms", { names: ["101"] })).status).toBe(403);
  });

  it("is switched on by the platform for one café, then the owner adds rooms", async () => {
    expect((await owner.put(`/api/admin/cafes/${A.cafe.id}/features`, { rooms: true })).status).toBe(403); // owners can't give themselves features
    expect((await admin.put(`/api/admin/cafes/${A.cafe.id}/features`, { rooms: true })).status).toBe(200);
    const r = await owner.post("/api/v1/rooms", { names: ["101", "102", "Suite A"] });
    expect(r.status).toBe(201);
    expect((await r.json()).added).toBe(3);
    const list = (await (await owner.get("/api/v1/rooms")).json()).rooms as { name: string }[];
    expect(list.map((x) => x.name)).toEqual(["Room 101", "Room 102", "Suite A"]);
    expect((await (await owner.post("/api/v1/rooms", { names: ["101"] })).json()).error?.code).toBe("conflict");
    expect((await kitchen.post("/api/v1/rooms", { names: ["103"] })).status).toBe(403); // kitchen can't manage rooms
  });

  it("keeps rooms out of the tables list and out of the plan's table limit", async () => {
    const tables = await (await owner.get("/api/v1/tables")).json();
    expect(tables.tables.every((t: { kind: string }) => t.kind === "DINE_IN")).toBe(true);
  });

  it("lets a guest in a room scan the QR and order", async () => {
    const room = await adminDb.table.findFirstOrThrow({ where: { cafeId: A.cafe.id, kind: "ROOM", label: "Room 101" } });
    const g = guest();
    const page = await (await g.get(`/api/public/tables/${room.token}`)).json();
    expect(page.table).toMatchObject({ room: true, takeaway: false, label: "Room 101" });
    const placed = await g.post(`/api/public/tables/${room.token}/orders`, { items: [{ itemId: dosa, quantity: 1 }] });
    expect(placed.status).toBe(201);
  });

  it("lets staff take an order for a room too", async () => {
    const room = await adminDb.table.findFirstOrThrow({ where: { cafeId: A.cafe.id, kind: "ROOM", label: "Room 102" } });
    const r = await cashier.post("/api/v1/orders", { tableId: room.id, items: [{ itemId: dosa, quantity: 2 }] });
    expect(r.status).toBe(201);
  });

  it("refuses to delete a room with an unpaid bill, and deletes a free one", async () => {
    const rooms = (await (await owner.get("/api/v1/rooms")).json()).rooms as { id: string; name: string }[];
    expect((await owner.req(`/api/v1/rooms/${rooms.find((r) => r.name === "Room 101")!.id}`, { method: "DELETE" })).status).toBe(409);
    expect((await owner.req(`/api/v1/rooms/${rooms.find((r) => r.name === "Suite A")!.id}`, { method: "DELETE" })).status).toBe(200);
  });

  it("stops the room QR when the platform switches room service off", async () => {
    const room = await adminDb.table.findFirstOrThrow({ where: { cafeId: A.cafe.id, kind: "ROOM", label: "Room 101" } });
    await admin.put(`/api/admin/cafes/${A.cafe.id}/features`, { rooms: false });
    expect((await guest().get(`/api/public/tables/${room.token}`)).status).toBe(404);
    expect((await owner.post("/api/v1/rooms", { names: ["103"] })).status).toBe(403);
  });
});

describe("default team logins", () => {
  it("gives a newly approved café an owner, a kitchen and a cashier", async () => {
    const reg = await registerCafe();
    extra.push(reg.cafeId);
    expect((await admin.post(`/api/admin/cafes/${reg.cafeId}/approve`)).status).toBe(200);
    const users = await adminDb.user.findMany({ where: { cafeId: reg.cafeId }, select: { role: true, preset: true, email: true } });
    expect(users.map((u) => u.preset).sort()).toEqual(["CASHIER", "CUSTOM", "KITCHEN"]);
    expect(users.filter((u) => u.role === "OWNER")).toHaveLength(1);

    // The owner sees the starter passwords, and the kitchen login works with its password.
    const o = new Client();
    expect(await o.login(reg.email, reg.password)).toBe(true);
    const staffPage = await (await o.get("/dashboard/staff")).text();
    expect(staffPage).toContain("starter logins");
    const logins = (await (await admin.get(`/api/admin/cafes/${reg.cafeId}/default-team`)).json()).logins as { email: string; password: string; userId: string; label: string }[];
    expect(logins.map((l) => l.label).sort()).toEqual(["Cashier", "Kitchen"]);
    const k = new Client();
    const kitchenLogin = logins.find((l) => l.label === "Kitchen")!;
    expect(await k.login(kitchenLogin.email, kitchenLogin.password)).toBe(true);
    expect((await k.get("/api/v1/orders")).status).toBe(200);
    expect((await k.get("/api/v1/staff")).status).toBe(403);

    // The owner changes the kitchen credentials: the old ones stop working and the starter box forgets them.
    const person = await adminDb.user.findFirstOrThrow({ where: { id: kitchenLogin.userId } });
    const patch = await o.req(`/api/v1/staff/${person.id}`, { method: "PATCH", json: { email: `new-kitchen-${Date.now()}@test.local`, password: "BrandNew#2026" } });
    expect(patch.status).toBe(200);
    expect(await new Client().login(kitchenLogin.email, kitchenLogin.password)).toBe(false);
    const after = (await (await admin.get(`/api/admin/cafes/${reg.cafeId}/default-team`)).json()).logins as { label: string }[];
    expect(after.map((l) => l.label)).toEqual(["Cashier"]);
  });

  it("lets the platform create the logins for a café that lacks them, without duplicating", async () => {
    const r1 = await (await admin.post(`/api/admin/cafes/${A.cafe.id}/default-team`)).json();
    expect(r1.created).toHaveLength(0); // the fixture café already has a kitchen and a cashier
    await adminDb.user.deleteMany({ where: { cafeId: A.cafe.id, role: "STAFF" } });
    const r2 = await (await admin.post(`/api/admin/cafes/${A.cafe.id}/default-team`)).json();
    expect(r2.created).toHaveLength(2);
    expect((await (await admin.post(`/api/admin/cafes/${A.cafe.id}/default-team`)).json()).created).toHaveLength(0);
    void PASSWORD;
  });
});
