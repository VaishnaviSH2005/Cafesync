import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { STAFF_PRESETS } from "@/server/auth/permissions";
import { adminDb } from "@/server/db/client";
import { hashPassword } from "@/server/auth/password";
import { Client } from "./client";
import { cleanup, createApprovedCafe, loginAll, PASSWORD } from "./fixtures";

let A: Awaited<ReturnType<typeof createApprovedCafe>>;
const c = {} as Record<"owner" | "manager" | "cashier" | "waiter" | "kitchen", Client>;

beforeAll(async () => {
  A = await createApprovedCafe("role");
  const email = `waiter-${A.cafe.slug}@test.local`;
  await adminDb.user.create({ data: { cafeId: A.cafe.id, email, name: "Waiter", role: "STAFF", preset: "WAITER", permissions: STAFF_PRESETS.WAITER.permissions, passwordHash: await hashPassword(PASSWORD) } });
  [c.owner, c.manager, c.cashier, c.waiter, c.kitchen] = await loginAll(A.owner.email, A.manager.email, A.cashier.email, email, A.kitchen.email);
});
afterAll(() => cleanup([A.cafe.id]));

const PAGES = ["menu", "tables", "reservations", "orders", "kds", "billing", "reports", "guests", "staff", "settings"];
// Which screens each role can open. Everything else must send them back to their own screen.
const ALLOWED: Record<keyof typeof c, string[]> = {
  owner: PAGES,
  manager: PAGES.filter((p) => p !== "settings"),
  cashier: ["menu", "reservations", "orders", "billing", "guests"],
  waiter: ["menu", "reservations", "orders"],
  kitchen: ["menu", "kds"],
};

describe("each role has its own dashboard", () => {
  for (const role of Object.keys(ALLOWED) as (keyof typeof c)[]) {
    it(`${role} opens only their screens`, async () => {
      for (const page of PAGES) {
        const res = await c[role].get(`/dashboard/${page}`);
        expect([page, res.status === 200]).toEqual([page, ALLOWED[role].includes(page)]);
      }
    });
  }

  it("lands waiters and kitchen on their work screen", async () => {
    expect((await c.waiter.get("/dashboard")).headers.get("location")).toContain("/dashboard/orders");
    expect((await c.kitchen.get("/dashboard")).headers.get("location")).toContain("/dashboard/kds");
  });

  it("keeps coupons, settings and printers for the owner", async () => {
    for (const role of ["manager", "cashier", "waiter", "kitchen"] as const) {
      expect((await c[role].post("/api/v1/coupons", { code: "FREE", type: "FLAT", value: 100 })).status).toBe(403);
      expect((await c[role].get("/api/v1/settings")).status).toBe(403);
      expect((await c[role].get("/api/v1/printers")).status).toBe(403);
    }
    expect((await c.kitchen.get("/api/v1/cafe")).status).toBe(403);
  });
});
