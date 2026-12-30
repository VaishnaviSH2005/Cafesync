import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb } from "@/server/db/client";
import { Client } from "./client";
import { adminClient, cleanup, createApprovedCafe, loginAll } from "./fixtures";

let A: Awaited<ReturnType<typeof createApprovedCafe>>;
let owner: Client, cashier: Client, kitchen: Client, admin: Client;
let dosa: string, token: string;

beforeAll(async () => {
  A = await createApprovedCafe("payf");
  admin = await adminClient();
  [owner, cashier, kitchen] = await loginAll(A.owner.email, A.cashier.email, A.kitchen.email);
  const cat = await (await owner.post("/api/v1/menu/categories", { name: "Menu" })).json();
  dosa = (await (await owner.post("/api/v1/menu/items", { categoryId: cat.id, name: "Masala Dosa", pricePaise: 8000 })).json()).id;
  expect((await owner.put("/api/v1/takeaway", { slots: 1 })).status).toBe(200);
  token = (await adminDb.table.findFirstOrThrow({ where: { cafeId: A.cafe.id, kind: "TAKEAWAY" } })).token;
});
afterAll(() => cleanup([A.cafe.id]));

const order = () => new Client().post(`/api/public/tables/${token}/orders`, { items: [{ itemId: dosa, quantity: 1 }], guestPhone: "9812345670" });
const session = () => adminDb.tableSession.findFirst({ where: { cafeId: A.cafe.id, status: { not: "CLOSED" } } });

describe("pay first for takeaway", () => {
  it("is switched on by the owner", async () => {
    expect((await owner.req("/api/v1/settings", { method: "PATCH", json: { payFirstTakeaway: true } })).status).toBe(200);
  });

  it("keeps the order out of the kitchen until it is paid, then holds the token until it is served", async () => {
    const placed = await (await order()).json();
    expect(placed.order.status).toBe("PENDING_CONFIRMATION");
    // The counter can't wave it through without the money.
    expect((await cashier.req(`/api/v1/orders/${placed.order.id}`, { method: "PATCH", json: { action: "accept" } })).status).toBe(409);

    const s = (await session())!;
    const bill = await (await cashier.put(`/api/v1/billing/sessions/${s.id}`, {})).json();
    expect(bill.totalPaise).toBeGreaterThan(0);
    expect((await cashier.post(`/api/v1/billing/bills/${bill.id}/payments`, { mode: "CASH", amountPaise: bill.totalPaise })).status).toBeLessThan(300);

    expect((await adminDb.order.findUniqueOrThrow({ where: { id: placed.order.id } })).status).toBe("NEW");
    expect(await session()).not.toBeNull(); // token still theirs
    expect((await order()).status).toBe(409); // and nothing more can be added to a paid token

    for (const action of ["start", "ready"]) expect((await kitchen.req(`/api/v1/orders/${placed.order.id}`, { method: "PATCH", json: { action } })).status).toBe(200);
    expect((await cashier.req(`/api/v1/orders/${placed.order.id}`, { method: "PATCH", json: { action: "serve" } })).status).toBe(200);
    expect(await session()).toBeNull();
  });

  it("goes straight to the kitchen again when the platform switches it off", async () => {
    expect((await admin.put(`/api/admin/cafes/${A.cafe.id}/features`, { payFirst: false })).status).toBe(200);
    expect((await (await order()).json()).order.status).toBe("NEW");
  });
});
