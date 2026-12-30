import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb } from "@/server/db/client";
import { Client } from "./client";
import { adminClient, cleanup, createApprovedCafe, loginAll } from "./fixtures";

type Cafe = Awaited<ReturnType<typeof createApprovedCafe>>;
let A: Cafe;
let admin: Client, owner: Client, cashier: Client;
let dosa: string;

beforeAll(async () => {
  A = await createApprovedCafe("revw");
  admin = await adminClient();
  [owner, cashier] = await loginAll(A.owner.email, A.cashier.email);
  const cat = await (await owner.post("/api/v1/menu/categories", { name: "Menu" })).json();
  dosa = (await (await owner.post("/api/v1/menu/items", { categoryId: cat.id, name: "Masala Dosa", pricePaise: 8000 })).json()).id;
  await adminDb.table.createMany({ data: [1, 2, 3].map((number) => ({ cafeId: A.cafe.id, number, capacity: 4, token: `revw-${A.cafe.id}-${number}` })) });
});
afterAll(() => cleanup([A.cafe.id]));

const table = (number: number) => adminDb.table.findFirstOrThrow({ where: { cafeId: A.cafe.id, kind: "DINE_IN", number } });
/** Staff take an order with no phone number, raise the bill and return its id. */
async function counterBill(tableNo: number) {
  const t = await table(tableNo);
  expect((await cashier.post("/api/v1/orders", { tableId: t.id, items: [{ itemId: dosa, quantity: 1 }] })).status).toBe(201);
  const session = await adminDb.tableSession.findFirstOrThrow({ where: { tableId: t.id, status: { not: "CLOSED" } } });
  return (await (await cashier.put(`/api/v1/billing/sessions/${session.id}`, {})).json()) as { id: string; totalPaise: number };
}
const messages = () => adminDb.notification.findMany({ where: { cafeId: A.cafe.id, template: "review.request" } });

describe("WhatsApp review requests", () => {
  it("can't be switched on by the owner until the platform allows it", async () => {
    expect((await owner.req("/api/v1/settings", { method: "PATCH", json: { whatsappReview: true } })).status).toBe(403);
    expect((await admin.put(`/api/admin/cafes/${A.cafe.id}/features`, { whatsappReview: true })).status).toBe(200);
    expect((await owner.req("/api/v1/settings", { method: "PATCH", json: { whatsappReview: true } })).status).toBe(200);
  });

  it("makes guests give a number before ordering", async () => {
    const t = await table(1);
    const g = new Client();
    expect((await (await g.get(`/api/public/tables/${t.token}`)).json()).ordering).toMatchObject({ requirePhone: true, review: true });
    expect((await g.post(`/api/public/tables/${t.token}/orders`, { items: [{ itemId: dosa, quantity: 1 }] })).status).toBe(400);
    expect((await g.post(`/api/public/tables/${t.token}/orders`, { items: [{ itemId: dosa, quantity: 1 }], guestPhone: "9812345670" })).status).toBe(201);
  });

  it("needs a number at payment, then asks that guest for a review once", async () => {
    const bill = await counterBill(2);
    const pay = (extra: object) => cashier.post(`/api/v1/billing/bills/${bill.id}/payments`, { mode: "CASH", amountPaise: bill.totalPaise, ...extra });
    expect((await pay({})).status).toBe(400);
    expect(await messages()).toHaveLength(0);
    expect((await pay({ customerPhone: "9812345671" })).status).toBeLessThan(300);
    const sent = await messages();
    expect(sent).toHaveLength(1);
    expect(sent[0].recipient).toBe("+919812345671");

    const link = /\/review\/([^\s"]+)/.exec(JSON.stringify(sent[0].payload))![1];
    const g = new Client();
    expect((await g.post(`/api/public/reviews/${link}`, { rating: 5, comment: "Lovely" })).status).toBe(201);
    expect((await g.post(`/api/public/reviews/${link}`, { rating: 1 })).status).toBe(409);
    expect((await g.post("/api/public/reviews/not-a-real-token", { rating: 5 })).status).toBe(404);
  });

  it("stops when the platform switches the feature off", async () => {
    await admin.put(`/api/admin/cafes/${A.cafe.id}/features`, { whatsappReview: false });
    const bill = await counterBill(3);
    expect((await cashier.post(`/api/v1/billing/bills/${bill.id}/payments`, { mode: "CASH", amountPaise: bill.totalPaise })).status).toBeLessThan(300);
    expect(await messages()).toHaveLength(1);
  });
});
