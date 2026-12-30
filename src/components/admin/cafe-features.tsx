"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { inputCls, Switch, ToastProvider, useToast } from "@/components/ui/kit";
import { UPI_ADDON } from "@/lib/addons";
import { api } from "@/lib/api-client";
import { BASIC_FEATURES, CAFE_MODULES } from "@/lib/modules";
import { formatINR } from "@/lib/money";

const GROUPS = [
  { title: "What guests can do", keys: ["reservations", "onlinePayments", "upiPayments", "guestPhone", "takeaway", "rooms", "googleReview"] },
  { title: "Screens the café's team can open", keys: ["reports", "customers"] },
] as const;

/** One café's features: the basics every café has, and the extras the platform switches on or off. */
export function CafeFeatures(props: { cafeId: string; flags: Record<string, boolean>; googleReviewUrl: string }) {
  return <ToastProvider><Inner {...props} /></ToastProvider>;
}

function Inner({ cafeId, flags, googleReviewUrl }: { cafeId: string; flags: Record<string, boolean>; googleReviewUrl: string }) {
  const [link, setLink] = useState(googleReviewUrl);
  const router = useRouter();
  const toast = useToast();
  const [invoice, setInvoice] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const extras = CAFE_MODULES.filter((m) => !m.basic);
  const onCount = extras.filter((m) => flags[m.key]).length;

  const set = async (key: string, on: boolean) => {
    setBusy(key);
    try {
      const r = await api<{ invoice: string | null }>(`/api/admin/cafes/${cafeId}/features`, { method: "PUT", json: { [key]: on, ...(key === "upiPayments" && on ? { invoice } : {}) } });
      toast("ok", r.invoice ? `UPI payments on · invoice ${r.invoice}` : "Saved");
      router.refresh();
    } catch (e) { toast("err", (e as Error).message); }
    finally { setBusy(null); }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border bg-card p-6 shadow-card">
        <h2 className="font-serif text-xl font-semibold">Basic features <span className="ml-2 rounded-full bg-green-100 px-2.5 py-0.5 align-middle font-sans text-xs font-bold text-green-800">Always included</span></h2>
        <p className="mt-1 text-sm text-muted-foreground">Every café has these from day one. They are not switched on or off.</p>
        <ul className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {BASIC_FEATURES.map((f) => (
            <li key={f.label} className="flex gap-2.5">
              <Check className="mt-0.5 size-4.5 shrink-0 text-success" aria-hidden />
              <div><p className="text-sm font-semibold">{f.label}</p><p className="text-[13px] text-muted-foreground">{f.hint}</p></div>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border bg-card p-6 shadow-card">
        <h2 className="font-serif text-xl font-semibold">Extra features <span className="ml-2 font-sans text-sm font-semibold text-muted-foreground">{onCount} of {extras.length} on</span></h2>
        <p className="mt-1 text-sm text-muted-foreground">Switch these on or off for this café. A change takes effect at once, for everyone in the café.</p>
        <div className="mt-5 grid gap-8 lg:grid-cols-2">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <h3 className="mb-2 text-xs font-bold tracking-wide text-ink-500 uppercase">{g.title}</h3>
              <ul className="divide-y">
                {g.keys.map((key) => {
                  const m = CAFE_MODULES.find((x) => x.key === key)!;
                  return (
                    <li key={key} className="py-3">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">{m.label}{key === "upiPayments" && <span className="ml-2 rounded-full bg-gold-50 px-2 py-0.5 text-[11px] font-bold text-gold-600">Add-on {formatINR(UPI_ADDON.pricePaise)}</span>}</p>
                          <p className="text-[13px] text-muted-foreground">{m.hint}</p>
                        </div>
                        <Switch checked={!!flags[key]} label={m.label} disabled={busy === key} onChange={(v) => set(key, v)} />
                      </div>
                      {key === "upiPayments" && !flags[key] && (
                        <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={invoice} onChange={(e) => setInvoice(e.target.checked)} className="size-4 accent-cherry-600" /> Raise the {formatINR(UPI_ADDON.pricePaise)} + GST invoice when turning on</label>
                      )}
                      {key === "googleReview" && flags[key] && (
                        <form className="mt-2 flex gap-2" onSubmit={async (e) => {
                          e.preventDefault();
                          try { await api(`/api/admin/cafes/${cafeId}/features`, { method: "PUT", json: { googleReviewUrl: link.trim() } }); toast("ok", "Link saved"); router.refresh(); }
                          catch (err) { toast("err", (err as Error).message); }
                        }}>
                          <input type="url" value={link} onChange={(e) => setLink(e.target.value)} aria-label="Google Maps review link" placeholder="https://g.page/r/…/review" className={inputCls} />
                          <button type="submit" className="rounded-lg border px-3 text-sm font-semibold hover:bg-cream-200">Save</button>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
