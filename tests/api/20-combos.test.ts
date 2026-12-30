import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminDb } from "@/server/db/client";
import { Client } from "./client";
import { cleanup, createApprovedCafe, loginAll } from "./fixtures";

let A: Awaited<ReturnType<typeof createApprovedCafe>>;
let owner: Client;
let token: string, combo: string, idli: string, vada: string, choice: Record<string, string>;

beforeAll(async () => {
  A = await createApprovedCafe("combo");
  [owner] = await loginAll(A.owner.email);
  await adminDb.table.create({ data: { cafeId: A.cafe.id, number: 1, token: `combo-${A.cafe.id}` } });
  token = (await adminDb.table.findFirstOrThrow({ where: { cafeId: A.cafe.id, number: 1 } })).token;
  const cat = await (await owner.post("/api/v1/menu/categories", { name: "Tiffin" })).json();
  const dish = async (name: string) => (await (await owner.post("/api/v1/menu/items", { categoryId: cat.id, name, pricePaise: 4000 })).json()).id as string;
  [idli, vada] = [await dish("Idli"), await dish("Vada")];
  const group = await (await owner.post("/api/v1/menu/modifier-groups", { name: "Combo · Pick", minSelect: 1, maxSelect: 1, modifiers: [{ name: "Idli", dishId: idli }, { name: "Vada", dishId: vada }] })).json();
  choice = Object.fromEntries(group.modifiers.map((m: { id: string; name: string }) => [m.name, m.id]));
  combo = (await (await owner.post("/api/v1/menu/items", { categoryId: cat.id, name: "Combo", pricePaise: 6000, modifierGroupIds: [group.id] })).json()).id;
});
afterAll(() => cleanup([A.cafe.id]));

const order = (name: string) => new Client().post(`/api/public/tables/${token}/orders`, { items: [{ itemId: combo, quantity: 1, modifierIds: [choice[name]] }], guestPhone: "9812345670" });
const soldOut = (id: string) => adminDb.menuItem.update({ where: { id }, data: { isAvailable: false } });

describe("combo choices follow dish stock", () => {
  it("refuses a sold-out dish inside a combo, and takes the other one", async () => {
    await soldOut(idli);
    expect((await order("Idli")).status).toBe(409);
    expect((await order("Vada")).status).toBeLessThan(300);
  });
});
