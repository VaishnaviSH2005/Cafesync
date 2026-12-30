"use client";

import { Loader2, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ReceiptView, type Paper } from "@/components/receipt-view";
import { Button } from "@/components/ui/button";
import { Field, inputCls, Segmented, Switch, useToast } from "@/components/ui/kit";
import { api } from "@/lib/api-client";
import type { BillDesign } from "@/lib/bill-design";
import type { Receipt } from "@/lib/receipt";

const TOGGLES = [
  ["showLogo", "Logo"], ["showAddress", "Address"], ["showPhone", "Phone number"], ["showGstin", "GSTIN"], ["showFssai", "FSSAI number"],
  ["showDate", "Date and time"], ["showCustomer", "Guest's name"], ["showRate", "Price of one item"], ["showItemDetails", "Sizes and add-ons"],
] as const;

/** A made-up order, so the owner sees the design before a real bill exists. */
function sample(cafe: Receipt["cafe"], design: BillDesign, footer: string, gstInclusive: boolean): Receipt {
  return {
    cafe, design, footer, gstInclusive, billNo: 128, status: "PAID", dateIso: "2026-01-15T13:45:00+05:30", table: "Table 4", customerName: "Anita",
    items: [
      { name: "Masala Dosa", detail: "Extra butter", qty: 2, unitPaise: 9000, totalPaise: 18000 },
      { name: "Filter Coffee", detail: null, qty: 2, unitPaise: 3000, totalPaise: 6000 },
    ],
    subtotalPaise: 24000, discountPaise: 0, couponCode: null, serviceChargePaise: 0, taxBreakup: [{ rateBps: 500, taxable: 22857, cgst: 571, sgst: 572 }],
    roundOffPaise: 0, tipPaise: 0, totalPaise: 24000, paidPaise: 24000, payments: [{ mode: "CASH", amountPaise: 24000 }], upi: null,
  };
}

export function BillDesigner({ cafe, design, footer, gstInclusive }: { cafe: Receipt["cafe"]; design: BillDesign; footer: string; gstInclusive: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [d, setD] = useState(design);
  const [note, setNote] = useState(footer);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof BillDesign>(k: K, v: BillDesign[K]) => setD((now) => ({ ...now, [k]: v }));

  const save = async () => {
    setBusy(true);
    try {
      await api("/api/v1/settings", { method: "PATCH", json: { billDesign: d, billing: { footerNote: note } } });
      toast("ok", "Bill design saved"); router.refresh();
    } catch (e) { toast("err", (e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_340px]">
      <section className="space-y-4 rounded-2xl border bg-card p-5 shadow-card">
        <Field label="Heading" hint="For example “Tax Invoice”. Empty hides it."><input className={inputCls} maxLength={40} value={d.title} onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="Line under your name" hint="A slogan, branch or website."><input className={inputCls} maxLength={80} value={d.headerNote} onChange={(e) => set("headerNote", e.target.value)} /></Field>
        <Field label="Message at the bottom"><input className={inputCls} maxLength={160} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div>
          <p className="mb-2 text-sm font-semibold">Show on the bill</p>
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {TOGGLES.map(([k, label]) => (
              <label key={k} className="flex items-center justify-between gap-3 text-sm"><span>{label}</span><Switch label={label} checked={d[k]} onChange={(v) => set(k, v)} /></label>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">If you charge GST, the law asks for your GSTIN on the bill.</p>
        </div>
        <Field label="Heading position"><Segmented value={d.align} onChange={(v) => set("align", v)} options={[{ value: "center", label: "Centre" }, { value: "left", label: "Left" }]} /></Field>
        <Field label="Lettering" hint="Screen and browser printing. Thermal printers use their own."><Segmented value={d.font} onChange={(v) => set("font", v)} options={[{ value: "sans", label: "Plain" }, { value: "serif", label: "Classic" }, { value: "mono", label: "Typewriter" }]} /></Field>
        <Field label="Text size"><Segmented value={d.textSize} onChange={(v) => set("textSize", v)} options={[{ value: "small", label: "Small" }, { value: "normal", label: "Normal" }, { value: "large", label: "Large" }]} /></Field>
        <Field label="Usual paper"><Segmented value={d.paper} onChange={(v) => set("paper", v)} options={[{ value: "80", label: "80 mm" }, { value: "58", label: "58 mm" }, { value: "a4", label: "A4" }]} /></Field>
        <p className="rounded-lg bg-cream-200 px-3 py-2 text-sm">Every bill carries the <b>CafeSync</b> watermark. It can&apos;t be removed.</p>
        <Button onClick={save} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Save />} Save bill design</Button>
      </section>
      <section aria-label="Bill preview" className="xl:sticky xl:top-20">
        <p className="mb-2 text-sm font-semibold">Preview <span className="font-normal text-muted-foreground">(sample order)</span></p>
        <div className="overflow-x-auto rounded-2xl bg-cream-200 p-3">
          <ReceiptView r={sample(cafe, d, note, gstInclusive)} paper={d.paper as Paper} qrSvg={null} />
        </div>
      </section>
    </div>
  );
}
