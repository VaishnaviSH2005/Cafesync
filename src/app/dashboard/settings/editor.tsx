"use client";

import { Copy, KeyRound, Loader2, Plus, Printer, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputCls, Modal, Segmented, Select, Switch, ToastProvider, useToast } from "@/components/ui/kit";
import { UPI_ADDON } from "@/lib/addons";
import { api } from "@/lib/api-client";
import { agentConfig, linkLabel, LINKS } from "@/lib/printer-link";
import type { CafeSettings } from "@/lib/cafe-settings";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ScannerField } from "./scanner-field";

interface Settings {
  accentColor: string; gstInclusive: boolean; gstPercent: number | null; serviceChargePct: number; requirePhone: boolean; phoneAllowed: boolean; reviewAllowed: boolean; payFirstAllowed: boolean; payFirstTakeaway: boolean; whatsappReview: boolean; reviewUrl: string; reviewAutomatic: boolean; hoursOnly: boolean; minOrderPaise: number;
  geofence: CafeSettings["geofence"]; hasLocation: boolean; billing: CafeSettings["billing"]; upiAddon: boolean; happyHour: CafeSettings["happyHour"];
  razorpay: { keyId: string; hasSecret: boolean; hasWebhookSecret: boolean }; webhookUrl: string;
}
interface PrinterRow { target: Record<string, unknown>; id: string; name: string; kind: string; connection: string; purpose: string; isDefault: boolean; paired: boolean; lastSeenAt: string | null }
interface Coupon { id: string; code: string; type: "PERCENT" | "FLAT"; value: number; minOrderPaise: number; usedCount: number; usageLimit: number | null; validUntil: string | null; isActive: boolean }
interface Props { section: string; settings: Settings; printers: PrinterRow[]; coupons: Coupon[]; categories: { id: string; name: string }[]; canPayments: boolean }

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SWATCHES = ["#9B1B30", "#7A1424", "#1F5F4A", "#1E4E8C", "#8A4B12", "#4A2C6F", "#2A1A17"];

export function SettingsEditor(props: Props) {
  return <ToastProvider><Inner {...props} /></ToastProvider>;
}

function Card({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-card sm:p-6">
      <h2 className="font-serif text-xl font-semibold">{title}</h2>
      {sub && <p className="mt-0.5 text-sm text-muted-foreground">{sub}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    // the whole row is tappable
    <label className="flex cursor-pointer items-center justify-between gap-4">
      <span className="text-sm font-semibold">{label}{hint && <span className="block font-normal text-muted-foreground">{hint}</span>}</span>
      <Switch label={label} checked={checked} onChange={onChange} />
    </label>
  );
}

function useSave() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const save = async (fn: () => Promise<unknown>, ok = "Saved") => {
    setBusy(true);
    try { await fn(); toast("ok", ok); router.refresh(); return true; }
    catch (e) { toast("err", (e as Error).message); return false; }
    finally { setBusy(false); }
  };
  return { busy, save };
}

const SaveButton = ({ busy, onClick }: { busy: boolean; onClick: () => void }) => (
  <Button onClick={onClick} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Save />} Save</Button>
);

function Inner({ section, settings, printers, coupons, categories, canPayments }: Props) {
  switch (section) {
    case "billing": return <Billing s={settings} canPayments={canPayments} />;
    case "ordering": return <Rules s={settings} />;
    case "reviews": return <Reviews s={settings} />;
    case "look": return <Branding s={settings} />;
    case "happyhour": return <HappyHourCard s={settings} categories={categories} />;
    case "payments": return <Gateway s={settings} canPayments={canPayments} />;
    case "printers": return <Printers printers={printers} />;
    case "coupons": return <Coupons coupons={coupons} />;
    default: return null;
  }
}

function Billing({ s, canPayments }: { s: Settings; canPayments: boolean }) {
  const { busy, save } = useSave();
  const [b, setB] = useState(s.billing);
  const [inclusive, setInclusive] = useState(s.gstInclusive);
  const [charge, setCharge] = useState(String(s.serviceChargePct));
  const [gst, setGst] = useState(s.gstPercent == null ? "" : String(s.gstPercent));
  return (
    <Card title="Billing" sub="What appears on the bill and how tax is worked out.">
      <Field label="GST %" hint="Applies to every dish from the next order. Leave empty to keep each dish's own rate."><input className={inputCls} type="number" min={0} max={28} step={0.01} value={gst} onChange={(e) => setGst(e.target.value)} placeholder="For example 5" /></Field>
      <Field label="Menu prices"><Segmented value={inclusive ? "in" : "ex"} onChange={(v) => setInclusive(v === "in")} options={[{ value: "in", label: "Include GST" }, { value: "ex", label: "GST added on top" }]} /></Field>
      <Field label="Service charge %" hint="Voluntary by law: staff can remove it from any bill."><input className={inputCls} inputMode="decimal" value={charge} onChange={(e) => setCharge(e.target.value)} /></Field>
      {s.upiAddon ? (
        <>
          <Field label="UPI ID" hint={canPayments ? "Type it, or upload your scanner below." : "Only the owner can change this."}><input className={inputCls} placeholder="yourcafe@okaxis" disabled={!canPayments} value={b.upiId} onChange={(e) => setB({ ...b, upiId: e.target.value })} /></Field>
          <ScannerField value={b.upiQrKey} disabled={!canPayments} onChange={(upiQrKey, upiId) => setB((now) => ({ ...now, upiQrKey, upiId: upiId ?? now.upiId }))} />
        </>
      ) : (
        <div className="rounded-xl border-2 border-dashed border-cream-400 bg-cream-100 p-4 text-sm">
          <p className="font-semibold">{UPI_ADDON.name} · {formatINR(UPI_ADDON.pricePaise)} / {UPI_ADDON.intervalDays} days</p>
          <p className="mt-1 text-muted-foreground">{UPI_ADDON.summary} {UPI_ADDON.note}</p>
          <p className="mt-1 text-muted-foreground">To switch it on, open a ticket under Account &amp; help or contact CafeSync.</p>
        </div>
      )}
      <Field label="Loyalty points per ₹100 spent" hint="0 turns loyalty off"><input className={inputCls} type="number" min={0} max={100} value={b.pointsPer100} onChange={(e) => setB({ ...b, pointsPer100: Number(e.target.value) || 0 })} /></Field>
      <Toggle label="Print the bill automatically when paid" checked={b.autoPrintBill} onChange={(v) => setB({ ...b, autoPrintBill: v })} />
      <Toggle label="Print kitchen tickets automatically" checked={b.autoPrintKot} onChange={(v) => setB({ ...b, autoPrintKot: v })} />
      <SaveButton busy={busy} onClick={() => save(() => api("/api/v1/settings", { method: "PATCH", json: { gstInclusive: inclusive, gstPercent: gst.trim() === "" ? null : Number(gst), serviceChargePct: Number(charge) || 0, billing: { ...b, footerNote: undefined, ...(canPayments ? {} : { upiId: undefined, upiQrKey: undefined }) } } }))} />
    </Card>
  );
}

function Rules({ s }: { s: Settings }) {
  const { busy, save } = useSave();
  const [phone, setPhone] = useState(s.requirePhone);
  const [hours, setHours] = useState(s.hoursOnly);
  const [payFirst, setPayFirst] = useState(s.payFirstTakeaway);
  const [min, setMin] = useState(s.minOrderPaise ? String(s.minOrderPaise / 100) : "");
  const [geo, setGeo] = useState(s.geofence);
  return (
    <Card title="Ordering rules" sub="Protect the kitchen from prank or remote orders.">
      {s.phoneAllowed
        ? <Toggle label="Ask guests for their mobile number" hint="Asked right after scanning. Guests can't skip it." checked={phone} onChange={setPhone} />
        : <p className="rounded-lg bg-cream-200 px-3 py-2 text-sm"><b>Guests&apos; mobile number</b> isn&apos;t switched on for your café. Ask CafeSync to allow it.</p>}
      {s.payFirstAllowed && <Toggle label="Pay first for takeaway orders" hint="Takeaway guests pay before the order reaches the kitchen." checked={payFirst} onChange={setPayFirst} />}
      <Toggle label="Only accept table orders during opening hours" hint="Uses your Opening hours" checked={hours} onChange={setHours} />
      <Field label="Minimum first order (₹)"><input className={inputCls} inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} placeholder="No minimum" /></Field>
      <Toggle label="Only accept orders from inside the café" hint={s.hasLocation ? "Guests are asked to share their location" : "Needs your map location (Café details)"} checked={geo.enabled} onChange={(v) => setGeo({ ...geo, enabled: v })} />
      {geo.enabled && <Field label="Allowed distance (metres)"><input className={inputCls} type="number" min={50} max={5000} value={geo.radiusM} onChange={(e) => setGeo({ ...geo, radiusM: Number(e.target.value) || 300 })} /></Field>}
      <SaveButton busy={busy} onClick={() => save(() => api("/api/v1/settings", { method: "PATCH", json: { ...(s.phoneAllowed ? { requirePhone: phone } : {}), ...(s.payFirstAllowed ? { payFirstTakeaway: payFirst } : {}), hoursOnly: hours, minOrderPaise: Math.round((Number(min) || 0) * 100), geofence: geo } }))} />
    </Card>
  );
}

function Reviews({ s }: { s: Settings }) {
  const { busy, save } = useSave();
  const [on, setOn] = useState(s.whatsappReview);
  const [url, setUrl] = useState(s.reviewUrl);
  return (
    <Card title="WhatsApp reviews" sub="Ask guests for a review once their bill is paid.">
      <Toggle label="Send a review link on WhatsApp" hint="Guests must enter their mobile number after scanning, and staff must enter it before taking payment." checked={on} onChange={setOn} />
      <Field label="Your Google review link (optional)" hint="Leave empty to collect star ratings in CafeSync instead."><input className={inputCls} type="url" maxLength={300} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://g.page/r/…/review" /></Field>
      <p className="rounded-lg bg-cream-200 px-3 py-2 text-sm">{s.reviewAutomatic ? "Messages are sent automatically when a bill is paid." : "Automatic sending isn't set up yet. After payment, press “Send review link” on the bill to send it from WhatsApp."}</p>
      <SaveButton busy={busy} onClick={() => save(() => api("/api/v1/settings", { method: "PATCH", json: { whatsappReview: on, reviewUrl: url.trim() } }))} />
    </Card>
  );
}

function Branding({ s }: { s: Settings }) {
  const { busy, save } = useSave();
  const [colour, setColour] = useState(s.accentColor);
  return (
    <Card title="Your colour" sub="Used on the guest menu and the A4 bill.">
      <div className="flex flex-wrap items-center gap-2">
        {SWATCHES.map((c) => <button key={c} aria-label={`Colour ${c}`} aria-pressed={colour.toLowerCase() === c.toLowerCase()} onClick={() => setColour(c)} style={{ background: c }} className={cn("tap size-9 rounded-full border-2", colour.toLowerCase() === c.toLowerCase() ? "border-ink-900 ring-2 ring-cream-400" : "border-white")} />)}
        <input type="color" aria-label="Custom colour" value={colour} onChange={(e) => setColour(e.target.value)} className="h-9 w-12 cursor-pointer rounded border" />
      </div>
      <SaveButton busy={busy} onClick={() => save(() => api("/api/v1/settings", { method: "PATCH", json: { accentColor: colour } }))} />
    </Card>
  );
}

function HappyHourCard({ s, categories }: { s: Settings; categories: Props["categories"] }) {
  const { busy, save } = useSave();
  const [h, setH] = useState(s.happyHour);
  const flip = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const chip = (on: boolean) => cn("rounded-full border px-3 py-1.5 text-sm font-semibold", on ? "border-cherry-600 bg-cherry-600 text-white" : "hover:bg-cream-200");
  return (
    <Card title="Happy hour" sub="Prices drop automatically during the window, on the guest menu and at the counter.">
      <Toggle label="Happy hour is on" checked={h.enabled} onChange={(v) => setH({ ...h, enabled: v })} />
      <div className="grid grid-cols-3 gap-3">
        <Field label="From"><input type="time" className={inputCls} value={h.from} onChange={(e) => setH({ ...h, from: e.target.value })} /></Field>
        <Field label="To"><input type="time" className={inputCls} value={h.to} onChange={(e) => setH({ ...h, to: e.target.value })} /></Field>
        <Field label="% off"><input type="number" min={0} max={90} className={inputCls} value={h.percentOff} onChange={(e) => setH({ ...h, percentOff: Number(e.target.value) || 0 })} /></Field>
      </div>
      <div className="flex flex-wrap gap-2">{DAYS.map((d, i) => <button key={d} aria-pressed={h.days.includes(i)} className={chip(h.days.includes(i))} onClick={() => setH({ ...h, days: flip(h.days, i) })}>{d}</button>)}</div>
      <div>
        <p className="mb-2 text-sm font-semibold">Categories <span className="font-normal text-muted-foreground">(none selected = whole menu)</span></p>
        <div className="flex flex-wrap gap-2">{categories.map((c) => <button key={c.id} aria-pressed={h.categoryIds.includes(c.id)} className={chip(h.categoryIds.includes(c.id))} onClick={() => setH({ ...h, categoryIds: flip(h.categoryIds, c.id) })}>{c.name}</button>)}</div>
      </div>
      <SaveButton busy={busy} onClick={() => save(() => api("/api/v1/settings", { method: "PATCH", json: { happyHour: h } }))} />
    </Card>
  );
}

function Gateway({ s, canPayments }: { s: Settings; canPayments: boolean }) {
  const { busy, save } = useSave();
  const [keyId, setKeyId] = useState(s.razorpay.keyId);
  const [secret, setSecret] = useState("");
  const [hook, setHook] = useState("");
  return (
    <Card title="Online payments (Razorpay)" sub="Optional. Guests pay from their phone and the bill closes itself.">
      {!canPayments ? <p className="text-sm text-muted-foreground">Only the owner can manage payment keys.</p> : (
        <>
          <Field label="Key ID"><input className={inputCls} placeholder="rzp_test_…" value={keyId} onChange={(e) => setKeyId(e.target.value)} autoComplete="off" /></Field>
          <Field label="Key secret" hint={s.razorpay.hasSecret ? "Saved. Leave blank to keep it." : "Stored encrypted; never shown again."}><input className={inputCls} type="password" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="new-password" /></Field>
          <Field label="Webhook secret" hint={s.razorpay.hasWebhookSecret ? "Saved. Leave blank to keep it." : undefined}><input className={inputCls} type="password" value={hook} onChange={(e) => setHook(e.target.value)} autoComplete="new-password" /></Field>
          <p className="rounded-lg bg-cream-200 px-3 py-2 text-xs break-all">In Razorpay → Webhooks, add <b>{s.webhookUrl}</b> for the event <b>payment.captured</b>.</p>
          <div className="flex gap-2">
            <SaveButton busy={busy} onClick={() => save(async () => { await api("/api/v1/settings", { method: "PATCH", json: { razorpay: { keyId, keySecret: secret || undefined, webhookSecret: hook || undefined } } }); setSecret(""); setHook(""); })} />
            {s.razorpay.hasSecret && <Button variant="outline" disabled={busy} onClick={() => save(async () => { await api("/api/v1/settings", { method: "PATCH", json: { razorpay: null } }); setKeyId(""); }, "Disconnected")}>Disconnect</Button>}
          </div>
        </>
      )}
    </Card>
  );
}

function Printers({ printers }: { printers: PrinterRow[] }) {
  const { busy, save } = useSave();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [token, setToken] = useState<{ name: string; config: string } | null>(null);
  const blank = { name: "", kind: "THERMAL_80", purpose: "BILL", link: "windows", share: "\\\\localhost\\POS80", com: "COM5", host: "", port: "9100" };
  const [form, setForm] = useState(blank);
  const add = async () => {
    const { link, share, com, host, port, ...base } = form;
    const target = link === "windows" ? { type: link, share } : link === "bluetooth" ? { type: link, port: com } : link === "lan" ? { type: link, host, port: Number(port) || 9100 } : { type: "browser" };
    if (await save(() => api("/api/v1/printers", { json: { ...base, kind: link === "browser" ? base.kind : base.kind === "A4" ? "THERMAL_80" : base.kind, connection: link === "browser" ? "BROWSER" : "AGENT", target } }), "Printer added")) { setAdding(false); setForm(blank); }
  };

  const pair = async (p: PrinterRow) => {
    await save(async () => { const r = await api<{ token: string }>(`/api/v1/printers/${p.id}/pair`, { method: "POST" }); setToken({ name: p.name, config: agentConfig(location.origin, r.token, p.target) }); }, "New pairing token created");
  };
  return (
    <Card title="Printers" sub="No thermal printer? Bills print from the browser.">
      <ul className="divide-y">
        {printers.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-2 py-3">
            <Printer className="size-4 text-cherry-600" />
            <span className="min-w-0 flex-1 text-sm font-semibold">{p.name}<span className="block font-normal text-muted-foreground">{p.purpose === "BILL" ? "Bills" : "Kitchen tickets"} · {linkLabel(p.target) ? `${linkLabel(p.target)} · ` : ""}{p.kind === "A4" ? "A4" : `${p.kind.slice(-2)} mm`} · {p.paired ? (p.lastSeenAt ? `agent seen ${new Date(p.lastSeenAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : "waiting for agent") : p.target?.type && p.target.type !== "browser" ? "not paired yet" : "browser printing"}</span></span>
            {p.target?.type !== "browser" && <Button size="sm" variant="outline" disabled={busy} onClick={() => pair(p)}><KeyRound /> {p.paired ? "New token" : "Pair agent"}</Button>}
            {p.paired && <Button size="sm" variant="outline" disabled={busy} onClick={() => save(() => api(`/api/v1/printers/${p.id}/test`, { method: "POST" }), "Test slip queued")}>Test print</Button>}
            <button aria-label={`Delete ${p.name}`} className="tap p-2 text-ink-400 hover:text-destructive" onClick={() => save(() => api(`/api/v1/printers/${p.id}`, { method: "DELETE" }), "Printer removed")}><Trash2 className="size-4" /></button>
          </li>
        ))}
        {printers.length === 0 && <li className="py-3 text-sm text-muted-foreground">No printers yet.</li>}
      </ul>
      <Button variant="outline" onClick={() => setAdding(true)}><Plus /> Add printer</Button>

      <Modal open={adding} onClose={() => setAdding(false)} title="Add printer">
        <div className="space-y-3">
          <Field label="Name"><input className={inputCls} value={form.name} maxLength={40} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Counter printer" /></Field>
          <Field label="Connected by"><Segmented value={form.link} onChange={(link) => setForm({ ...form, link })} options={LINKS.map((l) => ({ value: l.value as string, label: l.label }))} /></Field>
          {form.link === "windows" && <Field label="Shared printer name" hint="Plug it into the counter PC, then Printer properties → Sharing."><input className={inputCls} value={form.share} onChange={(e) => setForm({ ...form, share: e.target.value })} /></Field>}
          {form.link === "bluetooth" && <Field label="COM port" hint="Pair the printer with the counter PC first. Bluetooth settings → More Bluetooth options → COM Ports (use the outgoing one)."><input className={inputCls} value={form.com} onChange={(e) => setForm({ ...form, com: e.target.value.toUpperCase() })} /></Field>}
          {form.link === "lan" && <div className="grid grid-cols-[1fr_110px] gap-3"><Field label="Printer IP address"><input className={inputCls} value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} placeholder="192.168.1.50" /></Field><Field label="Port"><input className={inputCls} inputMode="numeric" value={form.port} onChange={(e) => setForm({ ...form, port: e.target.value })} /></Field></div>}
          {form.link === "browser" && <p className="rounded-lg bg-cream-200 px-3 py-2 text-sm">Nothing to set up: bills open in the browser and you pick any printer your computer or phone already has.</p>}
          <Field label="Paper"><Select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="THERMAL_80">Thermal 80 mm</option><option value="THERMAL_58">Thermal 58 mm</option><option value="A4">A4 (browser only)</option></Select></Field>
          <Field label="Prints"><Select value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })}><option value="BILL">Bills</option><option value="KITCHEN">Kitchen tickets</option></Select></Field>
          <Button disabled={!form.name.trim() || busy || (form.link === "lan" && !form.host.trim())} onClick={add}>Add</Button>
        </div>
      </Modal>
      <Modal open={!!token} onClose={() => setToken(null)} title={`Set up the print agent — ${token?.name ?? ""}`}>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">On the counter PC, save this as <code>config.json</code> next to <code>agent.mjs</code>, then run <code>node agent.mjs</code> (see print-agent/README.md). It is shown only once.</p>
          <pre className="overflow-x-auto rounded-lg bg-cream-200 p-3 font-mono text-xs">{token?.config}</pre>
          <Button variant="outline" onClick={() => navigator.clipboard.writeText(token!.config).then(() => toast("ok", "Copied"))}><Copy /> Copy</Button>
        </div>
      </Modal>
    </Card>
  );
}

function Coupons({ coupons }: { coupons: Coupon[] }) {
  const { busy, save } = useSave();
  const [adding, setAdding] = useState(false);
  const blank = { code: "", type: "PERCENT" as "PERCENT" | "FLAT", value: "", min: "", until: "", limit: "" };
  const [f, setF] = useState(blank);
  const create = async () => {
    const ok = await save(() => api("/api/v1/coupons", {
      json: { code: f.code, type: f.type, value: Math.round(Number(f.value) * 100), minOrderPaise: Math.round((Number(f.min) || 0) * 100), validUntil: f.until || null, usageLimit: Number(f.limit) || null },
    }), "Coupon created");
    if (ok) { setAdding(false); setF(blank); }
  };
  return (
    <Card title="Coupons" sub="Codes the cashier can apply to a bill.">
      <ul className="divide-y">
        {coupons.map((c) => (
          <li key={c.id} className="flex items-center gap-3 py-2.5 text-sm">
            <span className="rounded-lg bg-gold-50 px-2.5 py-1 font-mono font-bold text-gold-600">{c.code}</span>
            <span className="min-w-0 flex-1">{c.type === "PERCENT" ? `${c.value / 100}% off` : `${formatINR(c.value)} off`}
              <span className="block text-muted-foreground">{c.minOrderPaise ? `over ${formatINR(c.minOrderPaise)} · ` : ""}used {c.usedCount}{c.usageLimit ? ` of ${c.usageLimit}` : ""}{c.validUntil ? ` · until ${new Date(new Date(c.validUntil).getTime() - 1).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""}</span></span>
            <button aria-label={`Delete ${c.code}`} className="tap p-2 text-ink-400 hover:text-destructive" onClick={() => save(() => api(`/api/v1/coupons/${c.id}`, { method: "DELETE" }), "Coupon removed")}><Trash2 className="size-4" /></button>
          </li>
        ))}
        {coupons.length === 0 && <li className="py-3 text-sm text-muted-foreground">No coupons yet.</li>}
      </ul>
      <Button variant="outline" onClick={() => setAdding(true)}><Plus /> New coupon</Button>
      <Modal open={adding} onClose={() => setAdding(false)} title="New coupon">
        <div className="space-y-3">
          <Field label="Code"><input className={cn(inputCls, "uppercase")} value={f.code} maxLength={24} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder="WELCOME10" /></Field>
          <div className="flex items-end gap-3">
            <Segmented value={f.type} onChange={(type) => setF({ ...f, type })} options={[{ value: "PERCENT", label: "% off" }, { value: "FLAT", label: "₹ off" }]} />
            <Field label="Value" className="flex-1"><input className={inputCls} inputMode="decimal" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} /></Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Min bill ₹"><input className={inputCls} inputMode="decimal" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} /></Field>
            <Field label="Valid until"><input type="date" className={inputCls} value={f.until} onChange={(e) => setF({ ...f, until: e.target.value })} /></Field>
            <Field label="Max uses"><input className={inputCls} type="number" min={1} value={f.limit} onChange={(e) => setF({ ...f, limit: e.target.value })} /></Field>
          </div>
          <Button disabled={busy || !f.code.trim() || !Number(f.value)} onClick={create}>Create coupon</Button>
        </div>
      </Modal>
    </Card>
  );
}
