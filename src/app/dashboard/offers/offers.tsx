"use client";

import { Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Empty, Field, inputCls, Modal, PageHeader, Select, Textarea, useToast } from "@/components/ui/kit";
import { api } from "@/lib/api-client";
import { offerSummary, todayInIndia, type OfferState } from "@/lib/offers";
import { cn } from "@/lib/utils";

interface Offer {
  id: string; title: string; details: string | null; type: "PERCENT" | "FLAT" | "NONE"; value: number; minOrderPaise: number; maxDiscountPaise: number | null;
  startsOn: string; endsOn: string; isPublished: boolean; state: OfferState;
}

const STATE = { live: ["Live now", "bg-green-100 text-green-900"], scheduled: ["Scheduled", "bg-amber-100 text-amber-900"], draft: ["Not published", "bg-cream-200 text-ink-700"], ended: ["Ended", "bg-cream-200 text-ink-400"] } as const;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const body = (o: Offer, isPublished: boolean) => ({ title: o.title, details: o.details, type: o.type, value: o.value, minOrderPaise: o.minOrderPaise, maxDiscountPaise: o.maxDiscountPaise, startsOn: o.startsOn, endsOn: o.endsOn, isPublished });

export function Offers({ offers }: { offers: Offer[] }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<Offer | "new" | null>(null);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); toast("ok", ok); router.refresh(); } catch (e) { toast("err", (e as Error).message); }
  };

  return (
    <>
      <PageHeader title="Offers & discounts" sub="Publish an offer for the days you choose. The best live offer comes off each bill by itself."
        actions={<Button onClick={() => setEditing("new")}><Plus /> New offer</Button>} />
      {offers.length ? (
        <ul className="space-y-3">
          {offers.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-4 rounded-2xl border bg-card p-4 shadow-card">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2"><span className="font-serif text-xl font-semibold">{o.title}</span><span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", STATE[o.state][1])}>{STATE[o.state][0]}</span></p>
                <p className="text-sm font-semibold text-primary">{offerSummary(o)}</p>
                <p className="text-sm text-muted-foreground">{day(o.startsOn)} to {day(o.endsOn)}{o.details ? `. ${o.details}` : ""}</p>
              </div>
              <div className="flex items-center gap-2">
                {o.state !== "ended" && <Button size="sm" variant={o.isPublished ? "outline" : "primary"} onClick={() => run(() => api(`/api/v1/offers/${o.id}`, { method: "PUT", json: body(o, !o.isPublished) }), o.isPublished ? "Unpublished" : "Published")}>{o.isPublished ? "Unpublish" : "Publish"}</Button>}
                <Button size="sm" variant="ghost" aria-label={`Edit ${o.title}`} onClick={() => setEditing(o)}><Pencil /></Button>
                <Button size="sm" variant="ghost" aria-label={`Delete ${o.title}`} onClick={() => window.confirm(`Delete "${o.title}"? Past bills keep their discount.`) && run(() => api(`/api/v1/offers/${o.id}`, { method: "DELETE" }), "Deleted")}><Trash2 /></Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon={<Tag />} title="No offers yet" sub="Create one, choose its dates and publish it. Guests see it on your menu." />
      )}
      {editing && <OfferForm offer={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function OfferForm({ offer, onClose }: { offer: Offer | null; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState<"PERCENT" | "FLAT">(offer?.type === "FLAT" ? "FLAT" : "PERCENT");
  return (
    <Modal open onClose={onClose} title={offer ? "Edit offer" : "New offer"}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const n = (k: string) => Math.round((Number(f.get(k)) || 0) * 100); // rupees → paise, percent → basis points
        const json = { title: f.get("title"), details: f.get("details"), type, value: n("value"), minOrderPaise: n("minOrder"), maxDiscountPaise: type === "PERCENT" ? n("maxDiscount") || null : null, startsOn: f.get("startsOn"), endsOn: f.get("endsOn"), isPublished: f.has("isPublished") };
        setBusy(true);
        try {
          await api(offer ? `/api/v1/offers/${offer.id}` : "/api/v1/offers", { method: offer ? "PUT" : "POST", json });
          toast("ok", "Saved"); onClose(); router.refresh();
        } catch (err) { toast("err", (err as Error).message); setBusy(false); }
      }}>
        <Field label="Title" className="sm:col-span-2"><input name="title" required minLength={3} maxLength={60} defaultValue={offer?.title} placeholder="Weekend treat" className={inputCls} /></Field>
        <Field label="Discount type"><Select value={type} onChange={(e) => setType(e.target.value as "PERCENT" | "FLAT")}><option value="PERCENT">Percentage</option><option value="FLAT">Rupees off</option></Select></Field>
        <Field label={type === "PERCENT" ? "Percent off" : "Rupees off"}><input name="value" type="number" required min={1} max={type === "PERCENT" ? 100 : 100000} step="any" defaultValue={offer ? offer.value / 100 : ""} className={inputCls} /></Field>
        <Field label="Minimum order, ₹ (optional)"><input name="minOrder" type="number" min={0} step="any" defaultValue={offer?.minOrderPaise ? offer.minOrderPaise / 100 : ""} className={inputCls} /></Field>
        {type === "PERCENT" && <Field label="Most it takes off, ₹ (optional)"><input name="maxDiscount" type="number" min={0} step="any" defaultValue={offer?.maxDiscountPaise ? offer.maxDiscountPaise / 100 : ""} className={inputCls} /></Field>}
        <Field label="Starts"><input name="startsOn" type="date" required defaultValue={offer?.startsOn ?? todayInIndia()} className={inputCls} /></Field>
        <Field label="Ends"><input name="endsOn" type="date" required defaultValue={offer?.endsOn} className={inputCls} /></Field>
        <Field label="Details (optional)" className="sm:col-span-2"><Textarea name="details" maxLength={200} defaultValue={offer?.details ?? ""} /></Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="isPublished" defaultChecked={offer?.isPublished ?? true} className="size-4 accent-cherry-600" />Publish it to guests</label>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>Save offer</Button>
        </div>
      </form>
    </Modal>
  );
}
