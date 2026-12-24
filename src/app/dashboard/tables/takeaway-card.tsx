"use client";

import { Download, Loader2, Minus, Plus, Save, ShoppingBag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useToast } from "@/components/ui/kit";
import { api } from "@/lib/api-client";

/** For cafés (or counters) with no tables: one QR, and every guest who scans it gets a numbered takeaway token. */
export function TakeawayCard({ slots, inUse, url, qr }: { slots: number; inUse: number; url: string; qr: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const [n, setN] = useState(slots);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await api("/api/v1/takeaway", { method: "PUT", json: { slots: n } }); toast("ok", n ? `${n} takeaway tokens ready` : "Takeaway tokens switched off"); router.refresh(); }
    catch (e) { toast("err", (e as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <section className="mt-6 rounded-2xl border bg-card p-5 shadow-card sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-cherry-50 text-cherry-700"><ShoppingBag className="size-5" /></span>
        <div>
          <h2 className="font-serif text-xl font-semibold">Takeaway &amp; counter orders (no table)</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Put <b>one QR</b> at your counter or door. Each guest who scans it gets the next free <b>token</b> (Token 1, Token 2…) and orders from their phone. Guests must type their <b>mobile number</b> before they can order, so you can reach them. The kitchen and the bill show the token number, and you call it out when it is ready. Print the QR and put it near the counter. A token is free again as soon as its bill is paid.</p>
        </div>
      </div>

      <div className="mt-5 grid gap-6 md:grid-cols-[auto_1fr] md:items-center">
        <div className="text-center">
          {qr && slots > 0 ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt="Takeaway QR code" className="mx-auto size-40 rounded-xl border bg-white p-2" />
          ) : <div className="mx-auto flex size-40 items-center justify-center rounded-xl border-2 border-dashed text-sm text-muted-foreground">Set tokens to get the QR</div>}
          {qr && slots > 0 && <a className={buttonVariants({ variant: "outline", size: "sm", className: "mt-2" })} href={qr} download="takeaway-qr.png"><Download /> Download</a>}
        </div>
        <div className="space-y-3">
          <div>
            <p className="mb-1.5 text-sm font-semibold">How many takeaway tokens at the same time?</p>
            <div className="inline-flex items-center gap-1 rounded-xl border bg-card p-1">
              <button type="button" aria-label="Fewer tokens" onClick={() => setN(Math.max(0, n - 1))} className="flex size-10 items-center justify-center rounded-lg hover:bg-cream-200"><Minus className="size-4" /></button>
              <span aria-label="Takeaway tokens" className="w-12 text-center font-serif text-xl font-semibold">{n}</span>
              <button type="button" aria-label="More tokens" onClick={() => setN(Math.min(50, n + 1))} className="flex size-10 items-center justify-center rounded-lg hover:bg-cream-200"><Plus className="size-4" /></button>
            </div>
            <p className="mt-1.5 text-[13px] text-muted-foreground">Think of the most takeaway guests you could have waiting or paying at once. 0 switches takeaway ordering off.</p>
          </div>
          <Button onClick={save} disabled={busy || n === slots}>{busy ? <Loader2 className="animate-spin" /> : <Save />} Save</Button>
          {slots > 0 && <p className="text-sm text-muted-foreground">{inUse} of {slots} in use right now · guests open <span className="font-semibold break-all text-foreground">{url}</span></p>}
        </div>
      </div>
    </section>
  );
}
