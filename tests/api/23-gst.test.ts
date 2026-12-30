import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb } from "@/server/db/client";
import { Client } from "./client";
import { cleanup, createApprovedCafe, loginAll } from "./fixtures";

type Cafe = Awaited<ReturnType<typeof createApprovedCafe>>;
let A: Cafe;
let owner: Client, manager: Client;
let categoryId: string, dish: string;

beforeAll(async () => {
  A = await createApprovedCafe("gstr");
  [owner, manager] = await loginAll(A.owner.email, A.manager.email);
  categoryId = (await (await owner.post("/api/v1/menu/categories", { name: "Menu" })).json()).id;
  dish = (await (await owner.post("/api/v1/menu/items", { categoryId, name: "Dosa", pricePaise: 10_000 })).json()).id;
});
afterAll(() => cleanup([A.cafe.id]));

const rate = async () => (await adminDb.menuItem.findUniqueOrThrow({ where: { id: dish } })).taxBps;

describe("GST", () => {
  it("is set by the owner only", async () => {
    expect((await manager.req("/api/v1/settings", { method: "PATCH", json: { gstPercent: 12 } })).status).toBe(403);
    expect((await manager.req(`/api/v1/menu/items/${dish}`, { method: "PATCH", json: { taxBps: 1800 } })).status).toBe(200);
    expect(await rate()).toBe(500);
    expect((await owner.req("/api/v1/settings", { method: "PATCH", json: { gstPercent: 40 } })).status).toBe(422);
    expect((await owner.req("/api/v1/settings", { method: "PATCH", json: { gstPercent: 12 } })).status).toBe(200);
  });

  it("applies the owner's rate to new orders", async () => {
    const t = await adminDb.table.create({ data: { cafeId: A.cafe.id, number: 1, capacity: 4, token: `gstr-${A.cafe.id}` } });
    expect((await owner.post("/api/v1/orders", { tableId: t.id, items: [{ itemId: dish, quantity: 1 }] })).status).toBe(201);
    expect((await adminDb.orderItem.findFirstOrThrow({ where: { cafeId: A.cafe.id } })).taxBps).toBe(1200);
  });
});
