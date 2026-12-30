"use client";

import { Download, Loader2, Minus, Plus, Printer, Save, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useToast } from "@/components/ui/kit";
import { api } from "@/lib/api-client";

/** For cafés (or counters) with no tables: one QR, and every guest who scans it gets a numbered takeaway token. */
export function TakeawayCard({ slots, inUse, qr }: { slots: number; inUse: number; url: string; qr: string | null }) {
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
          <p className="mt-0.5 text-sm text-muted-foreground">One QR at the counter. Each guest gets a token number.</p>
        </div>
      </div>

      <div className="mt-5 grid gap-6 md:grid-cols-[auto_1fr] md:items-center">
        <div className="text-center">
          {qr && slots > 0 ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt="Takeaway QR code" className="mx-auto size-40 rounded-xl border bg-white p-2" />
          ) : <div className="mx-auto flex size-40 items-center justify-center rounded-xl border-2 border-dashed text-sm text-muted-foreground">Set tokens to get the QR</div>}
          {qr && slots > 0 && (
            <div className="mt-2 flex justify-center gap-2">
              <Link className={buttonVariants({ size: "sm" })} href="/dashboard/tables/qr?only=takeaway"><Printer /> Print</Link>
              <a className={buttonVariants({ variant: "outline", size: "sm" })} href={qr} download="takeaway-qr.png"><Download /> PNG</a>
            </div>
          )}
        </div>
        <div className="space-y-3">
          <div>
            <p className="mb-1.5 text-sm font-semibold">Tokens at a time (0 = off)</p>
            <div className="inline-flex items-center gap-1 rounded-xl border bg-card p-1">
              <button type="button" aria-label="Fewer tokens" onClick={() => setN(Math.max(0, n - 1))} className="flex size-10 items-center justify-center rounded-lg hover:bg-cream-200"><Minus className="size-4" /></button>
              <span aria-label="Takeaway tokens" className="w-12 text-center font-serif text-xl font-semibold">{n}</span>
              <button type="button" aria-label="More tokens" onClick={() => setN(Math.min(50, n + 1))} className="flex size-10 items-center justify-center rounded-lg hover:bg-cream-200"><Plus className="size-4" /></button>
            </div>
          </div>
          <Button onClick={save} disabled={busy || n === slots}>{busy ? <Loader2 className="animate-spin" /> : <Save />} Save</Button>
          {slots > 0 && <p className="text-sm text-muted-foreground">{inUse} of {slots} in use right now </p>}
        </div>
      </div>
    </section>
  );
}
