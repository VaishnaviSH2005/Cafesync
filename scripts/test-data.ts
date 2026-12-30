/**
 * Testing data for every approved café on THIS computer: tables, a few dishes and some live orders.
 * Safe to run again: it only tops up what is missing.   npx tsx scripts/test-data.ts
 */
import "dotenv/config";
import { adminDb, db, disconnectAll } from "@/server/db/client";
import { runWithTenant } from "@/server/db/context";
import { createCategory, createItem } from "@/server/owner/menu";
import { applyOrderAction, createStaffOrder } from "@/server/owner/orders";
import { bulkCreateTables } from "@/server/owner/tables";
import { categoryInput, itemInput } from "@/schemas/menu";
import { placeOrderInput } from "@/schemas/order";
import { bulkTables } from "@/schemas/tables";

const MENU = {
  "Quick bites": [["Veg Sandwich", 60], ["French Fries", 80], ["Samosa (2 pcs)", 30], ["Paneer Roll", 90]],
  "Meals": [["Veg Thali", 130], ["Curd Rice", 70], ["Veg Fried Rice", 110]],
  "Drinks": [["Cold Coffee", 80], ["Sweet Lassi", 50], ["Lemon Tea", 25]],
} as const;

/** Orders to leave open, and how far the kitchen has taken each. */
const PROGRESS = [[], ["start"], ["start", "ready"], ["start", "ready", "serve"]] as const;

async function main() {
  if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? "")) throw new Error("This is for a local test database only");

  const cafes = await adminDb.cafe.findMany({
    where: { status: "APPROVED", deletedAt: null },
    select: { id: true, name: true, users: { where: { role: "OWNER" }, take: 1, select: { id: true } }, subscriptions: { where: { status: { not: "CANCELLED" } }, take: 1, select: { id: true, expiresAt: true, plan: { select: { maxTables: true, maxMenuItems: true } } } } },
  });

  for (const cafe of cafes) {
    const owner = cafe.users[0];
    if (!owner) continue;
    const sub = cafe.subscriptions[0];
    const plan = sub?.plan;
    // An expired café can neither add dishes nor take orders, so it could not be tested at all.
    if (sub && sub.expiresAt.getTime() < Date.now()) {
      await adminDb.subscription.update({ where: { id: sub.id }, data: { expiresAt: new Date(Date.now() + 30 * 86_400_000), status: "ACTIVE" } });
      console.log(`${cafe.name}: subscription had expired, extended by 30 days`);
    }
    try { await runWithTenant({ cafeId: cafe.id, actorType: "user", actorId: owner.id }, async () => {
      const have = await db.table.count({ where: { deletedAt: null, kind: "DINE_IN" } });
      const add = Math.min(8, plan?.maxTables ?? 8) - have;
      if (add > 0) await bulkCreateTables(bulkTables.parse({ count: add }));

      let room = (plan?.maxMenuItems ?? 1000) - (await db.menuItem.count({ where: { deletedAt: null } }));
      for (const [name, dishes] of Object.entries(MENU)) {
        const missing: (readonly [string, number])[] = [];
        for (const d of dishes) if (!(await db.menuItem.findFirst({ where: { name: d[0], deletedAt: null }, select: { id: true } }))) missing.push(d);
        if (!missing.length || room <= 0) continue;
        const category = (await db.menuCategory.findFirst({ where: { name, deletedAt: null }, select: { id: true } })) ?? (await createCategory(categoryInput.parse({ name })));
        for (const [dish, rupees] of missing.slice(0, room)) { await createItem(itemInput.parse({ categoryId: category.id, name: dish, pricePaise: rupees * 100 }), owner.id); room--; }
      }

      // Plain dishes only (no sizes or compulsory add-ons), from categories served all day.
      const dishes = (await db.menuItem.findMany({
        where: { deletedAt: null, isAvailable: true, category: { deletedAt: null, isActive: true } },
        include: { variants: true, category: true, modifierLinks: { include: { group: true } } },
      })).filter((i) => !i.variants.length && !i.category.schedule && i.modifierLinks.every((l) => l.group.minSelect === 0) && (i.stockCount == null || i.stockCount > 10));

      const free = await db.table.findMany({ where: { deletedAt: null, isActive: true, kind: "DINE_IN", sessions: { none: { status: { in: ["OPEN", "BILLING"] } } } }, orderBy: { number: "asc" }, select: { id: true } });
      const busy = await db.order.count({ where: { session: { status: { in: ["OPEN", "BILLING"] } } } });
      let made = 0;
      for (const [n, steps] of PROGRESS.entries()) {
        if (busy >= PROGRESS.length || !free[n] || dishes.length < 2) break;
        const items = [0, 1].map((k) => ({ itemId: dishes[(n * 2 + k) % dishes.length].id, quantity: 1 + ((n + k) % 2), modifierIds: [] }));
        const order = await createStaffOrder(free[n].id, placeOrderInput.parse({ items }), "Test data");
        for (const step of steps) await applyOrderAction(order.id, step);
        made++;
      }
      console.log(`${cafe.name}: +${Math.max(0, add)} tables, ${dishes.length} simple dishes, +${made} orders (${busy} were already open)`);
    }); } catch (e) { console.log(`${cafe.name}: FAILED - ${(e as Error).message}`); process.exitCode = 1; }
  }
}

main().catch((e) => { console.error(e.message ?? e); process.exitCode = 1; }).finally(disconnectAll);
