import type { Metadata } from "next";
import { PageHeader, ToastProvider } from "@/components/ui/kit";
import { requirePage } from "@/server/auth/page-guard";
import { listPrinters } from "@/server/billing/print";
import { db } from "@/server/db/client";
import { getMyDetails } from "@/server/platform/me";
import { runWithTenant } from "@/server/db/context";
import { listCoupons } from "@/server/owner/billing";
import { getProfile, listPhotos } from "@/server/owner/profile";
import { getSettings } from "@/server/owner/settings";
import { ProfileEditor } from "../profile/profile-editor";
import { BillDesigner } from "./bill-design";
import { SettingsEditor } from "./editor";
import { MyLogin } from "./my-login";
import { SECTIONS, type SectionKey } from "./section-list";
import { SettingsMenu } from "./sections";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

const PROFILE: SectionKey[] = ["cafe", "page", "photos", "hours", "legal", "reservations", "ordering"];

export default async function SettingsPage({ searchParams }: PageProps<"/dashboard/settings">) {
  const p = await requirePage({ permission: "cafe.settings.manage" });
  const tab = (await searchParams).tab;
  const data = await runWithTenant({ cafeId: p.cafeId!, actorType: "user", actorId: p.userId }, async () => ({
    settings: await getSettings(),
    profile: await getProfile(),
    photos: await listPhotos(),
    printers: await listPrinters(),
    coupons: await listCoupons(),
    categories: await db.menuCategory.findMany({ where: { deletedAt: null }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
  }));
  // Reviews only when the platform allows it; a login only for the person themselves.
  const allowed = SECTIONS.map((s) => s.key).filter((k) => (k !== "reviews" || data.settings.reviewAllowed) && (k !== "login" || !p.impersonation));
  const current = allowed.find((k) => k === tab) ?? "cafe";
  const section = SECTIONS.find((s) => s.key === current)!;
  const me = current === "login" ? await getMyDetails(p.userId) : null;
  const plain = JSON.parse(JSON.stringify(data)) as typeof data;

  return (
    <div>
      <PageHeader title="Settings" sub="Everything about your café, in one place." />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <SettingsMenu current={current} allowed={allowed} />
        <div className={current === "bill" ? "min-w-0 space-y-5" : "min-w-0 max-w-3xl space-y-5"}>
          <div>
            <h2 className="font-serif text-2xl font-semibold">{section.label}</h2>
            <p className="text-sm text-muted-foreground">{section.sub}</p>
          </div>
          {PROFILE.includes(current) && <ProfileEditor key={current} section={current} profile={plain.profile} photos={plain.photos} />}
          {!PROFILE.includes(current) && current !== "login" && current !== "bill" && (
            <SettingsEditor key={current} section={current} settings={plain.settings} printers={plain.printers as never} coupons={plain.coupons as never} categories={plain.categories} canPayments={p.permissions.has("cafe.billing.manage")} />
          )}
          {current === "bill" && <ToastProvider><BillDesigner
            cafe={{ name: plain.profile.name, address: [plain.profile.addressLine, plain.profile.locality, plain.profile.city, plain.profile.pincode].filter(Boolean).join(", "), phone: plain.profile.phones[0] ?? null, gstin: plain.profile.gstin, fssai: plain.profile.fssai, logo: plain.profile.logo, accent: plain.settings.accentColor }}
            design={plain.settings.billDesign} footer={plain.settings.billing.footerNote} gstInclusive={plain.settings.gstInclusive} /></ToastProvider>}
          {/* Ordering has two halves: the on/off switches above, the protections here. */}
          {current === "ordering" && <SettingsEditor section="ordering" settings={plain.settings} printers={[]} coupons={[]} categories={[]} canPayments={false} />}
          {me && <ToastProvider><MyLogin me={me} /></ToastProvider>}
        </div>
      </div>
    </div>
  );
}
