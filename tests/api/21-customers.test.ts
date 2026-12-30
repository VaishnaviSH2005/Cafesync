import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb } from "@/server/db/client";
import { Client } from "./client";
import { cleanup, createApprovedCafe, loginAll } from "./fixtures";

type Cafe = Awaited<ReturnType<typeof createApprovedCafe>>;
let A: Cafe, B: Cafe;
let owner: Client, cashier: Client, other: Client;
let id: string;

beforeAll(async () => {
  A = await createApprovedCafe("cust");
  B = await createApprovedCafe("cust2");
  [owner, cashier, other] = await loginAll(A.owner.email, A.cashier.email, B.owner.email);
});
afterAll(() => cleanup([A.cafe.id, B.cafe.id]));

describe("customers", () => {
  it("adds a guest once, in +91 form", async () => {
    const res = await cashier.post("/api/v1/customers", { phone: "98123 45678", name: "Asha", birthday: "1995-04-02", diet: "VEG", email: "" });
    expect(res.status).toBe(201);
    id = (await res.json()).id;
    const row = await adminDb.customer.findUniqueOrThrow({ where: { id } });
    expect(row).toMatchObject({ phone: "+919812345678", diet: "VEG", email: null, whatsappOptIn: false });
    expect((await owner.post("/api/v1/customers", { phone: "9812345678" })).status).toBe(409);
    expect((await owner.post("/api/v1/customers", { phone: "123" })).status).toBe(422);
  });

  it("keeps each café's list to itself", async () => {
    expect((await other.req(`/api/v1/customers/${id}`, { method: "PATCH", json: { name: "Taken" } })).status).toBe(404);
    expect(await (await other.get("/api/v1/customers/export")).text()).not.toContain("9812345678");
    expect((await new Client().post("/api/v1/customers", { phone: "9812345679" })).status).toBe(401);
  });

  it("lets only the owner or a manager export and import", async () => {
    expect((await cashier.get("/api/v1/customers/export")).status).toBe(403);
    expect((await cashier.post("/api/v1/customers/sync", {})).status).toBe(403);
    const csv = await (await owner.get("/api/v1/customers/export")).text();
    expect(csv).toContain("Asha,9812345678");
    expect(await (await owner.post("/api/v1/customers/sync", {})).json()).toEqual({ bills: 0, added: 0 });
  });

  it("imports a past bill once, and counts what that guest spent", async () => {
    const table = await adminDb.table.create({ data: { cafeId: A.cafe.id, number: 1, capacity: 4, token: `cust-${A.cafe.id}` } });
    const session = await adminDb.tableSession.create({ data: { cafeId: A.cafe.id, tableId: table.id, status: "CLOSED", tokenHash: `cust-${A.cafe.id}` } });
    await adminDb.bill.create({ data: { cafeId: A.cafe.id, sessionId: session.id, billNo: 9001, status: "PAID", totalPaise: 600_000, paidAt: new Date(), customerPhone: "+919812345678" } });
    const sync = async () => (await owner.post("/api/v1/customers/sync", {})).json();
    expect(await sync()).toEqual({ bills: 1, added: 0 });
    expect(await sync()).toEqual({ bills: 0, added: 0 });
    expect(await adminDb.customer.findUniqueOrThrow({ where: { id } })).toMatchObject({ visits: 1, loyaltyPoints: 0 });
    expect(await (await owner.get("/api/v1/customers/export")).text()).toContain("Asha,9812345678,,1,6000,0");
  });
});
