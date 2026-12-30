import type { Metadata } from "next";
import { ACTION_PERMISSIONS, type OrderAction } from "@/lib/order-rules";
import { requirePage } from "@/server/auth/page-guard";
import { runWithTenant } from "@/server/db/context";
import { stockList } from "@/server/owner/menu";
import { listOrders, listServiceRequests, orderPhones } from "@/server/owner/orders";
import { OrdersBoard } from "./orders-board";

export const metadata: Metadata = { title: "Orders" };
export const dynamic = "force-dynamic";

export default async function OrdersPage({ searchParams }: PageProps<"/dashboard/orders">) {
  const p = await requirePage({ permission: ["orders.view", "orders.manage"] });
  const scope = (await searchParams).scope === "today" ? "today" : "active";
  const canOrder = p.permissions.has("orders.manage");

  const data = await runWithTenant({ cafeId: p.cafeId!, actorType: "user", actorId: p.userId }, async () => {
    const orders = await listOrders({ scope });
    return {
    orders,
    phones: await orderPhones(orders.map((o) => o.id)),
    requests: await listServiceRequests(),
    stock: p.permissions.has("menu.availability") || p.permissions.has("menu.manage") ? await stockList() : null,
    };
  });

  const allowed = Object.fromEntries(
    (Object.keys(ACTION_PERMISSIONS) as OrderAction[]).map((a) => [a, ACTION_PERMISSIONS[a].some((perm) => p.permissions.has(perm as never))]),
  ) as Record<OrderAction, boolean>;

  return <OrdersBoard scope={scope} allowed={allowed} canOrder={canOrder} canBill={p.permissions.has("billing.collect")} {...JSON.parse(JSON.stringify(data))} />;
}
