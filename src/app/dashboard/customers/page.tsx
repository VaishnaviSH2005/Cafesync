import type { Metadata } from "next";
import { ToastProvider } from "@/components/ui/kit";
import { SEGMENTS, type Segment } from "@/lib/customers";
import { requirePage } from "@/server/auth/page-guard";
import { runWithTenant } from "@/server/db/context";
import { customerDirectory } from "@/server/owner/customers";
import { Customers } from "./customers";

export const metadata: Metadata = { title: "Customers" };
export const dynamic = "force-dynamic";

export default async function CustomersPage({ searchParams }: PageProps<"/dashboard/customers">) {
  const p = await requirePage({ permission: "customers.view" });
  const { q, segment } = await searchParams;
  const term = typeof q === "string" ? q.slice(0, 60) : "";
  const seg: Segment = SEGMENTS.find((s) => s.key === segment)?.key ?? "all";
  const data = await runWithTenant({ cafeId: p.cafeId!, actorType: "user", actorId: p.userId }, () => customerDirectory({ q: term, segment: seg }));
  return (
    <ToastProvider>
      <Customers {...data} q={term} segment={seg} canManage={p.permissions.has("staff.manage")} />
    </ToastProvider>
  );
}
