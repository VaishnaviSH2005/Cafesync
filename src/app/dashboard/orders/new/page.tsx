import type { Metadata } from "next";
import { requirePage } from "@/server/auth/page-guard";
import { runWithTenant } from "@/server/db/context";
import { staffMenu } from "@/server/owner/order-menu";
import { roomsAllowed } from "@/server/owner/rooms";
import { listTables } from "@/server/owner/tables";
import { NewOrder } from "./new-order";

export const metadata: Metadata = { title: "New order" };
export const dynamic = "force-dynamic";

export default async function NewOrderPage() {
  const p = await requirePage({ permission: "orders.manage" });
  const data = await runWithTenant({ cafeId: p.cafeId!, actorType: "user", actorId: p.userId }, async () => {
    const rooms = await roomsAllowed();
    const { tables, zones } = await listTables({ withTokens: true });
    return {
      // Real tables, the guests' takeaway tokens and (if allowed) rooms. Counter slots are hidden: "no table" picks them.
      tables: tables
        .filter((t) => t.isActive && (t.kind === "DINE_IN" || (t.kind === "TAKEAWAY" && t.number <= 2000) || (t.kind === "ROOM" && rooms)))
        .map((t) => ({ id: t.id, number: t.number, label: t.label, kind: t.kind, floor: zones.find((z) => z.id === t.zoneId)?.name ?? null })),
      menu: await staffMenu(),
    };
  });
  return <NewOrder {...JSON.parse(JSON.stringify(data))} />;
}
