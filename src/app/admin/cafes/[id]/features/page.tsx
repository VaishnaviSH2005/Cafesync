import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CafeFeatures } from "@/components/admin/cafe-features";
import { StatusBadge } from "@/components/status-badge";
import { requirePage } from "@/server/auth/page-guard";
import { getCafeDetail } from "@/server/platform/cafes";
import { cafeSubscription } from "@/server/platform/operations";

export const metadata: Metadata = { title: "Café features" };
export const dynamic = "force-dynamic";

export default async function CafeFeaturesPage({ params }: PageProps<"/admin/cafes/[id]/features">) {
  await requirePage({ roles: ["SUPER_ADMIN"] });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const detail = await getCafeDetail(id);
  if (!detail) notFound();
  const { cafe } = detail;
  const { flags } = await cafeSubscription(cafe.id);

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/admin/cafes/${cafe.id}`} className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"><ArrowLeft className="size-4" /> Back to {cafe.name}</Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-serif text-3xl font-semibold">Features</h1>
          <StatusBadge status={cafe.status} />
        </div>
        <p className="mt-1 text-muted-foreground">{cafe.name} · /{cafe.slug}</p>
      </div>
      {cafe.status === "PENDING" || cafe.status === "REJECTED"
        ? <p className="rounded-xl border border-dashed bg-card p-8 text-center text-muted-foreground">Features can be set once the café is approved.</p>
        : <CafeFeatures cafeId={cafe.id} flags={flags} googleReviewUrl={String((cafe.settings as { googleReviewUrl?: string } | null)?.googleReviewUrl ?? "")} />}
    </div>
  );
}
