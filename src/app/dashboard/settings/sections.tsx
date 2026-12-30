"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { SECTIONS, type SectionKey } from "./section-list";

/** The settings menu, with a search box that looks through what each section holds. */
export function SettingsMenu({ current, allowed }: { current: SectionKey; allowed: SectionKey[] }) {
  const [q, setQ] = useState("");
  const term = q.trim().toLowerCase();
  const shown = SECTIONS.filter((s) => allowed.includes(s.key) && (!term || `${s.label} ${s.words}`.toLowerCase().includes(term)));
  return (
    <aside className="min-w-0 space-y-3 lg:sticky lg:top-20">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-400" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a setting…" aria-label="Find a setting"
          className="h-10 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-sm focus-visible:border-cherry-400 focus-visible:ring-4 focus-visible:ring-cherry-100 focus-visible:outline-none" />
      </div>
      <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto lg:flex-col">
        {shown.map((s, i) => (
          <div key={s.key} className="shrink-0">
            {s.group !== shown[i - 1]?.group && <p className="hidden px-3 pt-3 pb-1 text-[11px] font-bold tracking-widest text-ink-400 uppercase lg:block">{s.group}</p>}
            <Link href={`/dashboard/settings?tab=${s.key}`} aria-current={s.key === current ? "page" : undefined}
              className={cn("block rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap", s.key === current ? "bg-cherry-600 text-white" : "text-ink-700 hover:bg-cream-200")}>
              {s.label}
            </Link>
          </div>
        ))}
        {shown.length === 0 && <p className="px-3 py-2 text-sm text-muted-foreground">Nothing matches “{q}”.</p>}
      </nav>
    </aside>
  );
}
