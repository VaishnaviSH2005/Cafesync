"use client";

import { ArrowLeft, Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PageHeader, Switch, useToast } from "@/components/ui/kit";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";

export interface StockCategory { id: string; name: string; items: { id: string; name: string; isAvailable: boolean; stockCount: number | null }[] }

/**
 * Switch dishes off when they run out (and back on when they are back). It changes the guests' menu at once:
 * a sold-out dish can't be ordered. Used by the owner, the kitchen and anyone else who may mark items sold out.
 */
export function StockPanel({ categories, onClose }: { categories: StockCategory[]; onClose: () => void }) {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [onlyOut, setOnlyOut] = useState(false);
  const [mine, setMine] = useState<Record<string, boolean>>({}); // what this screen has just changed
  const [busy, setBusy] = useState<string | null>(null);

  const on = (i: StockCategory["items"][number]) => (mine[i.id] ?? i.isAvailable) && i.stockCount !== 0;
  const set = async (id: string, name: string, available: boolean) => {
    setBusy(id); setMine((m) => ({ ...m, [id]: available }));
    try { await api(`/api/v1/menu/items/${id}`, { method: "PATCH", json: { isAvailable: available } }); toast("ok", `${name} is ${available ? "back on the menu" : "marked sold out"}`); }
    catch (e) { setMine((m) => { const n = { ...m }; delete n[id]; return n; }); toast("err", (e as Error).message); }
    finally { setBusy(null); }
  };

  const shown = categories
    .map((c) => ({ ...c, items: c.items.filter((i) => (!q || i.name.toLowerCase().includes(q.toLowerCase())) && (!onlyOut || !on(i))) }))
    .filter((c) => c.items.length);
  const out = categories.reduce((n, c) => n + c.items.filter((i) => !on(i)).length, 0);

  return (
    <div>
      <PageHeader title="Stock" sub={out ? `${out} sold out right now` : "Everything is on the menu"} actions={<Button variant="outline" onClick={onClose}><ArrowLeft /> Back</Button>} />
      <p className="mb-4 text-sm text-muted-foreground">Switch a dish <b>off</b> when it runs out. Guests can no longer order it, and the waiter and cashier see it as sold out. Switch it on again when it is back.</p>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative min-w-52 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-300" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search dishes…" aria-label="Search dishes" className="h-11 w-full rounded-full border border-input bg-card pr-4 pl-9 text-sm outline-none focus:border-cherry-400 focus:ring-4 focus:ring-cherry-100" />
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold"><Switch checked={onlyOut} onChange={setOnlyOut} label="Show only sold-out dishes" /> Sold out only</label>
      </div>

      {shown.length === 0 && <p className="rounded-xl border border-dashed py-12 text-center text-muted-foreground">{onlyOut ? "Nothing is sold out." : "No dishes match."}</p>}
      <div className="space-y-6">
        {shown.map((c) => (
          <section key={c.id}>
            <h2 className="mb-2 font-serif text-lg font-semibold">{c.name}</h2>
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {c.items.map((i) => (
                <li key={i.id} className={cn("flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3", !on(i) && "border-cherry-200 bg-cherry-50/50")}>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{i.name}</span>
                    <span className={cn("text-xs font-semibold", on(i) ? "text-green-700" : "text-cherry-700")}>
                      {i.stockCount === 0 ? "Out of tracked stock" : on(i) ? (i.stockCount != null ? `${i.stockCount} left` : "Available") : "Sold out"}
                    </span>
                  </span>
                  <Switch checked={on(i)} label={`${i.name} available`} disabled={busy === i.id || i.stockCount === 0} onChange={(v) => set(i.id, i.name, v)} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
