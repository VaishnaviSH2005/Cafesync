"use client";

import { MapPin, QrCode } from "lucide-react";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { GuestControls, useT } from "@/components/guest";

export function TableHeader({ cafe, table }: { cafe: { name: string; slug: string; tagline: string | null; logo: string | null }; table: { number: number; label: string | null; zone: string | null; takeaway?: boolean; room?: boolean } }) {
  const t = useT();
  const name = table.label?.trim() || t("Table {n}", { n: table.number });
  return (
    <header className="bg-gradient-to-b from-cherry-800 to-cherry-700 rounded-b-3xl px-4 pt-4 pb-5 text-white">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between gap-3">
          <Link href={`/c/${cafe.slug}`} aria-label={`${cafe.name} home`}><Brand light /></Link>
          <GuestControls />
        </div>
        <div className="mt-4 flex items-center gap-3">
          {cafe.logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cafe.logo} alt="" className="size-12 rounded-xl border-2 border-white/60 bg-white object-cover" />
          )}
          <div className="min-w-0">
            <h1 className="font-serif text-2xl leading-tight font-semibold">{cafe.name}</h1>
            {cafe.tagline && <p className="mt-0.5 flex items-center gap-1.5 text-sm text-white/80"><MapPin className="size-3.5" /> {cafe.tagline}</p>}
          </div>
        </div>
        <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-neutral-900 shadow">
          <QrCode className="size-4" /> {t(table.takeaway ? "Your takeaway token: {table}" : table.room ? "You're in {table}" : "You're at {table}", { table: name })}{table.zone ? ` · ${table.zone}` : ""}
        </div>
        {table.room && <p className="mt-3 text-sm text-white/85">{t("Room service: order below and we'll bring it to your room.")}</p>}
        {table.takeaway && <p className="mt-3 text-sm text-white/85">{t("Order below. We'll call your token when it is ready, and you pay at the counter or from your phone.")}</p>}
      </div>
    </header>
  );
}
