import type { Metadata } from "next";
import { requirePage } from "@/server/auth/page-guard";
import { runWithTenant } from "@/server/db/context";
import QRCode from "qrcode";
import { listTables } from "@/server/owner/tables";
import { takeawayState } from "@/server/owner/takeaway";
import { TablesManager } from "./tables-manager";

export const metadata: Metadata = { title: "Tables & QR" };
export const dynamic = "force-dynamic";

export default async function TablesPage() {
  const p = await requirePage({ permission: "tables.manage" });
  const data = await runWithTenant({ cafeId: p.cafeId!, actorType: "user", actorId: p.userId }, async () => ({ ...(await listTables()), takeaway: await takeawayState() }));
  const qr = data.takeaway.slots > 0 ? await QRCode.toDataURL(data.takeaway.url, { margin: 2, width: 600 }) : null;
  return <TablesManager data={JSON.parse(JSON.stringify(data))} takeawayQr={qr} />;
}
