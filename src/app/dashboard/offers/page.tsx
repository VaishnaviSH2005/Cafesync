import type { Metadata } from "next";
import { ToastProvider } from "@/components/ui/kit";
import { requirePage } from "@/server/auth/page-guard";
import { runWithTenant } from "@/server/db/context";
import { listOffers } from "@/server/owner/offers";
import { Offers } from "./offers";

export const metadata: Metadata = { title: "Offers & discounts" };
export const dynamic = "force-dynamic";

export default async function OffersPage() {
  const p = await requirePage({ permission: "cafe.settings.manage" });
  const offers = await runWithTenant({ cafeId: p.cafeId!, actorType: "user", actorId: p.userId }, listOffers);
  return (
    <ToastProvider>
      <Offers offers={offers} />
    </ToastProvider>
  );
}
