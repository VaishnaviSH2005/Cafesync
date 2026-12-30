import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { todayInIndia } from "@/lib/offers";
import { adminDb } from "@/server/db/client";
import { Client } from "./client";
import { cleanup, createApprovedCafe, loginAll } from "./fixtures";

type Cafe = Awaited<ReturnType<typeof createApprovedCafe>>;
let A: Cafe;
let owner: Client, manager: Client, cashier: Client;
let session: string, offerId: string;

const day = (offset: number) => todayInIndia(new Date(Date.now() + offset * 86_400_000));
const offer = (extra: object = {}) => ({ title: "Weekend treat", type: "PERCENT", value: 1000, startsOn: day(0), endsOn: day(3), isPublished: true, ...extra });
const screen = async () => (await (await cashier.get(`/api/v1/billing/sessions/${session}`)).json()) as { totals: { discountPaise: number }; options: { offer: string; discountType: string } };

beforeAll(async () => {
  A = await createApprovedCafe("offr");
  [owner, manager, cashier] = await loginAll(A.owner.email, A.manager.email, A.cashier.email);
  const cat = await (await owner.post("/api/v1/menu/categories", { name: "Menu" })).json();
  const dosa = (await (await owner.post("/api/v1/menu/items", { categoryId: cat.id, name: "Masala Dosa", pricePaise: 10_000 })).json()).id;
  const t = await adminDb.table.create({ data: { cafeId: A.cafe.id, number: 1, capacity: 4, token: `offr-${A.cafe.id}` } });
  expect((await cashier.post("/api/v1/orders", { tableId: t.id, items: [{ itemId: dosa, quantity: 2 }] })).status).toBe(201);
  session = (await adminDb.tableSession.findFirstOrThrow({ where: { tableId: t.id } })).id;
});
afterAll(() => cleanup([A.cafe.id]));

describe("offers", () => {
  it("are published by the owner only", async () => {
    expect((await manager.post("/api/v1/offers", offer())).status).toBe(403);
    expect((await owner.post("/api/v1/offers", offer({ endsOn: day(-1) }))).status).toBe(422);
    const res = await owner.post("/api/v1/offers", offer({ isPublished: false }));
    expect(res.status).toBe(201);
    offerId = (await res.json()).id;
    expect((await screen()).totals.discountPaise).toBe(0);
  });

  it("come off the bill only while published and in date", async () => {
    await owner.put(`/api/v1/offers/${offerId}`, offer({ startsOn: day(1) }));
    expect((await screen()).totals.discountPaise).toBe(0);
    await owner.put(`/api/v1/offers/${offerId}`, offer());
    const s = await screen();
    expect(s.totals.discountPaise).toBe(2000);
    expect(s.options).toMatchObject({ offer: "Weekend treat", discountType: "NONE" });
  });

  it("lets a cashier raise the bill, with the offer recorded on it", async () => {
    const res = await cashier.put(`/api/v1/billing/sessions/${session}`, { discountType: "NONE", discountValue: 0 });
    expect(res.status).toBe(200);
    expect(await adminDb.bill.findFirstOrThrow({ where: { sessionId: session } })).toMatchObject({ offerId, discountPaise: 2000 });
  });
});
