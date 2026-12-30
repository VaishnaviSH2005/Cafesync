"use client";

import { Download, MessageCircle, Pencil, Plus, RefreshCw, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Empty, Field, inputCls, Modal, PageHeader, Select, Textarea, useToast } from "@/components/ui/kit";
import { api } from "@/lib/api-client";
import { DIETS, SEGMENTS, type Segment } from "@/lib/customers";

interface Customer {
  id: string; name: string | null; phone: string; email: string | null; diet: string | null; birthday: string | null; anniversary: string | null;
  notes: string | null; whatsappOptIn: boolean; visits: number; points: number; spentPaise: number; lastVisitAt: string | null;
}
interface Props {
  stats: { total: number; repeatPercent: number; points: number; inactive: number };
  matched: number; customers: Customer[]; q: string; segment: Segment; canManage: boolean;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const href = (segment: Segment, q: string) => `/dashboard/customers?${new URLSearchParams({ ...(segment !== "all" && { segment }), ...(q && { q }) })}`;

export function Customers({ stats, matched, customers, q, segment, canManage }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<Customer | "new" | null>(null);
  const [syncing, setSyncing] = useState(false);

  async function sync() {
    setSyncing(true);
    try {
      const r = await api<{ bills: number; added: number }>("/api/v1/customers/sync", { method: "POST" });
      toast("ok", r.bills ? `${r.bills} bill${r.bills === 1 ? "" : "s"} linked, ${r.added} new guest${r.added === 1 ? "" : "s"}` : "Already up to date");
      router.refresh();
    } catch (err) {
      toast("err", (err as Error).message);
    } finally {
      setSyncing(false);
    }
  }

  return (
    <>
      <PageHeader title="Customers" sub="Guest phonebook, visits and loyalty points" actions={
        <>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a file download, not a page */}
          {canManage && <a href="/api/v1/customers/export" className="inline-flex items-center gap-1.5 rounded-lg border bg-card px-3.5 py-2 text-sm font-semibold hover:bg-cream-200"><Download className="size-4" />Export CSV</a>}
          {canManage && <Button variant="secondary" onClick={sync} disabled={syncing}><RefreshCw className="size-4" />Import past bills</Button>}
          <Button onClick={() => setEditing("new")}><Plus className="size-4" />Add guest</Button>
        </>
      } />

      <dl className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([["Total guests", stats.total], ["Repeat guests", `${stats.repeatPercent}%`], ["Loyalty issued", `${stats.points} pts`], ["Away over 30 days", stats.inactive]] as const).map(([label, value]) => (
          <div key={label} className="rounded-2xl border bg-card p-4 shadow-card">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-1 font-serif text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Guest groups" className="flex flex-wrap gap-1.5">
          {SEGMENTS.map((s) => (
            <Link key={s.key} href={href(s.key, q)} title={s.hint} aria-current={s.key === segment ? "page" : undefined}
              className={s.key === segment ? "rounded-full bg-cherry-600 px-3.5 py-1.5 text-sm font-semibold text-white" : "rounded-full bg-cream-200 px-3.5 py-1.5 text-sm font-semibold text-ink-700 hover:bg-cream-300"}>{s.label}</Link>
          ))}
        </nav>
        <form action="/dashboard/customers" className="flex gap-2">
          {segment !== "all" && <input type="hidden" name="segment" value={segment} />}
          <input key={q} name="q" defaultValue={q} placeholder="Search name or mobile" aria-label="Search customers" className={`${inputCls} w-60`} />
          <Button type="submit" variant="secondary">Search</Button>
        </form>
      </div>

      {customers.length ? (
        <div className="overflow-x-auto rounded-2xl border bg-card shadow-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead><tr className="border-b text-left text-xs tracking-wide text-ink-500 uppercase"><th className="p-3">Guest</th><th className="p-3">Mobile</th><th className="p-3 text-right">Visits</th><th className="p-3 text-right">Spent</th><th className="p-3 text-right">Points</th><th className="p-3 text-right">Last visit</th><th className="p-3"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="border-b last:border-0">
                  <td className="p-3">
                    <span className="font-semibold">{c.name ?? "—"}</span>
                    {c.notes && <span className="block max-w-56 truncate text-xs text-muted-foreground" title={c.notes}>{c.notes}</span>}
                  </td>
                  <td className="p-3 tabular-nums">{c.phone}</td>
                  <td className="p-3 text-right tabular-nums">{c.visits}</td>
                  <td className="p-3 text-right tabular-nums">{rupees(c.spentPaise)}</td>
                  <td className="p-3 text-right tabular-nums">{c.points}</td>
                  <td className="p-3 text-right">{c.lastVisitAt ? day(c.lastVisitAt) : "—"}</td>
                  <td className="p-3">
                    <span className="flex justify-end gap-1">
                      {c.whatsappOptIn && <a href={`https://wa.me/${c.phone.replace("+", "")}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${c.name ?? c.phone}`} className="tap rounded-lg p-1.5 text-ink-500 hover:bg-cream-200"><MessageCircle className="size-4" /></a>}
                      <button onClick={() => setEditing(c)} aria-label={`Edit ${c.name ?? c.phone}`} className="tap rounded-lg p-1.5 text-ink-500 hover:bg-cream-200"><Pencil className="size-4" /></button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty icon={<Users />} title={q || segment !== "all" ? "No match" : "No customers yet"} sub="Guests appear here when a mobile number is added to their order or bill. You can also add them yourself." />
      )}
      <p className="mt-3 text-xs text-muted-foreground">{matched > customers.length ? `Showing ${customers.length} of ${matched} guests. Search to narrow the list.` : `${matched} guest${matched === 1 ? "" : "s"}`}</p>

      {editing && <GuestForm guest={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function GuestForm({ guest, onClose }: { guest: Customer | null; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Modal open onClose={onClose} title={guest ? "Edit guest" : "Add a guest"}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const json = { ...Object.fromEntries(form), whatsappOptIn: form.has("whatsappOptIn") };
        setBusy(true);
        try {
          await api(guest ? `/api/v1/customers/${guest.id}` : "/api/v1/customers", { method: guest ? "PATCH" : "POST", json });
          toast("ok", "Saved");
          onClose();
          router.refresh();
        } catch (err) {
          toast("err", (err as Error).message);
          setBusy(false);
        }
      }}>
        <Field label="Mobile number"><input name="phone" className={inputCls} inputMode="tel" required maxLength={14} defaultValue={guest?.phone} disabled={!!guest} /></Field>
        <Field label="Name (optional)"><input name="name" className={inputCls} maxLength={60} defaultValue={guest?.name ?? ""} /></Field>
        <Field label="Email (optional)"><input name="email" type="email" className={inputCls} maxLength={120} defaultValue={guest?.email ?? ""} /></Field>
        <Field label="Food preference">
          <Select name="diet" defaultValue={guest?.diet ?? ""}>
            <option value="">Not specified</option>
            {Object.entries(DIETS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        </Field>
        <Field label="Birthday (optional)"><input name="birthday" type="date" className={inputCls} defaultValue={guest?.birthday ?? ""} /></Field>
        <Field label="Anniversary (optional)"><input name="anniversary" type="date" className={inputCls} defaultValue={guest?.anniversary ?? ""} /></Field>
        <Field label="Notes (optional)" className="sm:col-span-2"><Textarea name="notes" maxLength={500} defaultValue={guest?.notes ?? ""} /></Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="whatsappOptIn" defaultChecked={guest?.whatsappOptIn} className="size-4 accent-cherry-600" />
          Guest agrees to receive offers and greetings on WhatsApp
        </label>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>{guest ? "Save" : "Add guest"}</Button>
        </div>
      </form>
    </Modal>
  );
}
