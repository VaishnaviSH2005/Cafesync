import { ExternalLink, Eye } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import type { NavItem } from "@/components/dashboard/nav";
import { DashboardShell } from "@/components/dashboard/shell";
import { Button } from "@/components/ui/button";
import { signOut } from "@/server/auth";
import { homeFor, requirePage } from "@/server/auth/page-guard";
import { moduleOn } from "@/lib/modules";
import { db } from "@/server/db/client";
import { runWithTenant } from "@/server/db/context";
import { stopImpersonationAction } from "@/app/admin/actions";

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const principal = await requirePage({ roles: ["OWNER", "MANAGER", "STAFF", "SUPER_ADMIN"] });
  if (principal.role === "SUPER_ADMIN" && !principal.impersonation) redirect("/admin");

  const live = principal.cafeStatus === "APPROVED";
  const info = principal.cafeId
    ? await runWithTenant({ cafeId: principal.cafeId, actorType: "user", actorId: principal.userId }, async () => ({
        cafe: await db.cafe.findFirst({ select: { name: true, slug: true, featureFlags: true } }),
        pending: live && principal.permissions.has("reservations.manage") ? await db.reservation.count({ where: { status: "PENDING", endsAt: { gt: new Date() } } }) : 0,
        waiting: live && (principal.permissions.has("orders.manage") || principal.permissions.has("orders.view")) ? await db.order.count({ where: { status: "PENDING_CONFIRMATION" } }) : 0,
      }))
    : null;

  const has = (...p: Parameters<typeof principal.permissions.has>[0][]) => p.some((x) => principal.permissions.has(x));
  const items: NavItem[] = [
    homeFor(principal) === "/dashboard" && { href: "/dashboard", label: has("staff.manage") ? "Overview" : "My shift", icon: "overview" as const },
    has("orders.view", "orders.manage") && { group: "Operations", href: "/dashboard/orders", label: "Orders", icon: "orders" as const, badge: info?.waiting || undefined },
    has("kds.use") && { group: "Operations", href: "/dashboard/kds", label: "Kitchen", icon: "kitchen" as const },
    has("billing.collect") && { group: "Operations", href: "/dashboard/billing", label: "Billing", icon: "billing" as const },
    has("reservations.manage") && { group: "Operations", href: "/dashboard/reservations", label: "Reservations", icon: "reservations" as const, badge: info?.pending || undefined },
    has("menu.manage", "menu.availability") && { group: "Manage", href: "/dashboard/menu", label: "Menu", icon: "menu" as const },
    has("tables.manage") && { group: "Manage", href: "/dashboard/tables", label: "Tables & QR", icon: "tables" as const },
    has("tables.manage") && moduleOn(info?.cafe?.featureFlags, "rooms") && { group: "Manage", href: "/dashboard/rooms", label: "Rooms", icon: "rooms" as const },
    has("customers.view") && { group: "Manage", href: "/dashboard/customers", label: "Customers", icon: "customers" as const },
    has("customers.view", "feedback.reply") && { group: "Manage", href: "/dashboard/guests", label: "Reviews", icon: "guests" as const },
    has("cafe.settings.manage") && { group: "Manage", href: "/dashboard/offers", label: "Offers", icon: "offers" as const },
    has("reports.view") && { group: "Manage", href: "/dashboard/reports", label: "Reports", icon: "reports" as const },
    has("staff.manage") && { group: "Manage", href: "/dashboard/staff", label: "Staff", icon: "staff" as const },
    has("cafe.settings.manage") && { group: "Manage", href: "/dashboard/settings", label: "Settings", icon: "settings" as const },
    { group: "Manage", href: "/dashboard/account", label: "Account & help", icon: "account" as const },
  ].filter(Boolean) as NavItem[];

  return (
    <div className="min-h-screen">
      {principal.impersonation && (
        <div role="status" className="sticky top-0 z-30 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 bg-ink-900 px-4 py-2.5 text-sm text-cream-100 print:hidden">
          <span className="inline-flex items-center gap-2 font-semibold"><Eye className="size-4 text-cherry-300" />
            Viewing <b>{info?.cafe?.name ?? "this café"}</b> as its owner — everything you do is logged.</span>
          <form action={stopImpersonationAction}><Button type="submit" size="sm" variant="secondary" className="h-8">Exit</Button></form>
        </div>
      )}
      <header className="sticky top-0 z-20 border-b bg-card/95 backdrop-blur print:hidden">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6">
          <Brand />
          <div className="flex items-center gap-3">
            {live && info?.cafe && (
              <Link href={`/c/${info.cafe.slug}`} target="_blank" className="hidden items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold text-primary hover:bg-cherry-50 sm:inline-flex">
                View public page <ExternalLink className="size-3.5" />
              </Link>
            )}
            <form action={async () => { "use server"; await signOut({ redirectTo: "/login" }); }} className="flex items-center">
              <span className="mr-4 hidden text-sm text-muted-foreground md:inline">{principal.name}</span>
              {!principal.impersonation && <Button variant="outline" size="sm" type="submit">Sign out</Button>}
            </form>
          </div>
        </div>
      </header>
      {live ? (
        <DashboardShell items={items} cafeName={info?.cafe?.name}>{children}</DashboardShell>
      ) : (
        <div className="mx-auto max-w-6xl px-6 py-10">{children}</div>
      )}
    </div>
  );
}
