import type { Metadata } from "next";
import Link from "next/link";
import { qrSvg } from "@/lib/qr";
import { QrCard } from "@/components/qr-card";
import { requirePage } from "@/server/auth/page-guard";
import { db } from "@/server/db/client";
import { runWithTenant } from "@/server/db/context";
import { listTables, qrFor } from "@/server/owner/tables";
import { takeawayState } from "@/server/owner/takeaway";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Print QR codes" };
export const dynamic = "force-dynamic";

/** `?only=` prints one table (its id), the takeaway card, or all rooms; without it, every table. */
export default async function QrSheet({ searchParams }: PageProps<"/dashboard/tables/qr">) {
  const p = await requirePage({ permission: "tables.manage" });
  const q = (await searchParams).only;
  const only = typeof q === "string" ? q : undefined;
  const { cafe, cards } = await runWithTenant({ cafeId: p.cafeId!, actorType: "user", actorId: p.userId }, async () => {
    const cafe = await db.cafe.findFirstOrThrow({ select: { name: true } });
    if (only === "takeaway") {
      const t = await takeawayState();
      const cards = t.allowed && t.slots > 0 ? [{ id: "takeaway", label: "Takeaway", floor: null, svg: qrSvg(t.url, { margin: 1 }) }] : [];
      return { cafe, cards };
    }
    const { tables, zones } = await listTables();
    const wanted = tables.filter((t) => (only === "rooms" ? t.kind === "ROOM" : only ? t.id === only : t.kind === "DINE_IN"));
    const cards = await Promise.all(wanted.map(async (t) => ({
      id: t.id, label: t.label?.trim() || `Table ${t.number}`, floor: zones.find((z) => z.id === t.zoneId)?.name ?? null,
      svg: (await qrFor(t.id, "svg")).body as string,
    })));
    return { cafe, cards };
  });

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <Link href={only === "rooms" ? "/dashboard/rooms" : "/dashboard/tables"} className="text-sm font-semibold text-primary hover:underline">← Back</Link>
          <h1 className="mt-1 font-serif text-3xl font-semibold">Print QR cards</h1>
          <p className="text-muted-foreground">{cards.length} card{cards.length === 1 ? "" : "s"} · four fit on an A4 sheet</p>
        </div>
        <PrintButton />
      </div>

      {cards.length === 0 ? (
        <p className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">Nothing to print yet.</p>
      ) : (
        <div className={cards.length === 1 ? "mx-auto max-w-sm" : "grid gap-4 sm:grid-cols-2 xl:grid-cols-3 print:grid-cols-2 print:gap-3"}>
          {cards.map((c) => <QrCard key={c.id} cafe={cafe.name} label={c.label} floor={c.floor} svg={c.svg} />)}
        </div>
      )}
    </div>
  );
}
