"use client";

import { Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { cn } from "@/lib/utils";

const control = "h-10 rounded-lg border border-input bg-card px-3 text-sm focus-visible:border-cherry-400 focus-visible:ring-4 focus-visible:ring-cherry-100 focus-visible:outline-none";

export interface Filters { q: string; status: string; city: string; plan: string }

/** Café list filters. Every change applies straight away; the address bar stays the source of truth. */
export function CafeFilters({ value, statuses, cities, plans, sort, dir }: {
  value: Filters; statuses: { value: string; label: string; count: number }[]; cities: string[]; plans: { code: string; name: string }[]; sort: string; dir: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(value.q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const go = (over: Partial<Filters>) => {
    clearTimeout(timer.current);
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...value, q, ...over, sort, dir })) if (v) p.set(k, v);
    start(() => router.replace(`/admin/cafes?${p}`, { scroll: false }));
  };
  const type = (text: string) => {
    setQ(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => go({ q: text }), 300);
  };
  const active = value.q || value.status || value.city || value.plan;

  return (
    <div className="space-y-3" role="search" aria-busy={pending}>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Status">
        {statuses.map((s) => (
          <button key={s.value} type="button" aria-pressed={value.status === s.value} onClick={() => go({ status: s.value })}
            className={cn("rounded-full border px-3.5 py-1.5 text-sm font-semibold", value.status === s.value ? "border-cherry-600 bg-cherry-600 text-white" : "bg-card hover:bg-cream-200")}>
            {s.label} <span className="tabular-nums opacity-70">{s.count}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-400" />
          <input type="search" value={q} onChange={(e) => type(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go({})} placeholder="Search name, owner, phone, area…" aria-label="Search cafés" className={cn(control, "w-full pl-9")} />
        </div>
        <select value={value.city} onChange={(e) => go({ city: e.target.value })} aria-label="City" className={control}>
          <option value="">All cities</option>{cities.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={value.plan} onChange={(e) => go({ plan: e.target.value })} aria-label="Plan" className={control}>
          <option value="">All plans</option>{plans.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
        </select>
        {active && (
          <button type="button" onClick={() => { setQ(""); go({ q: "", status: "", city: "", plan: "" }); }} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
            <X className="size-4" /> Clear
          </button>
        )}
      </div>
    </div>
  );
}
