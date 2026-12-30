"use client";

import { Copy, KeyRound, Pencil, Trash2, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputCls, Modal, PageHeader, Segmented, Select, Switch, useToast } from "@/components/ui/kit";
import { api } from "@/lib/api-client";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";

interface Person { id: string; name: string; email: string; phone: string | null; role: string; preset: string; permissions: string[]; isActive: boolean; lastLoginAt: string | null }
interface Shift { id: string; name: string; startedAt: string; endedAt: string | null; openingCashPaise: number; closingCashPaise: number | null; expectedCashPaise: number; collectedPaise: number; differencePaise: number | null; note: string | null }
interface Activity { id: string; action: string; meta: Record<string, unknown>; at: string; role: string | null; impersonated: boolean }

const LABELS: Record<string, string> = {
  "cafe.settings.manage": "Café settings and profile", "cafe.billing.manage": "Payment keys and subscription", "staff.manage": "Manage staff",
  "menu.manage": "Edit the menu", "menu.availability": "Mark items sold out", "tables.manage": "Tables and QR codes", "reservations.manage": "Reservations",
  "orders.view": "See orders", "orders.manage": "Take and update orders", "orders.cancel": "Cancel orders", "kds.use": "Kitchen display",
  "billing.collect": "Bills and payments", "billing.discount": "Give discounts", "reports.view": "All reports", "reports.own_shift": "Own shift report",
  "customers.view": "See customers", "feedback.reply": "Reply to reviews", "support.tickets": "Contact support",
};
const ROLES = [{ value: "CUSTOM", label: "Staff" }, { value: "KITCHEN", label: "Kitchen" }, { value: "WAITER", label: "Waiter" }, { value: "CASHIER", label: "Cashier" }, { value: "MANAGER", label: "Manager" }] as const;
type RoleChoice = (typeof ROLES)[number]["value"];

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const title = (p: Person) => (p.role === "STAFF" ? ROLES.find((x) => x.value === p.preset)?.label ?? "Staff" : p.role[0] + p.role.slice(1).toLowerCase());

interface Starter { userId: string; label: string; email: string; password: string }

export function StaffManager({ staff, shifts, activity, starters, me, grantable }: { staff: Person[]; shifts: Shift[]; activity: Activity[]; starters: Starter[]; me: { id: string; role: string }; grantable: string[] }) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<"people" | "shifts" | "activity">("people");
  const [editing, setEditing] = useState<Person | "new" | null>(null);
  const [secret, setSecret] = useState<{ email: string; password: string } | null>(null);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); toast("ok", ok); router.refresh(); } catch (e) { toast("err", (e as Error).message); }
  };
  const editable = (p: Person) => p.id !== me.id && p.role !== "OWNER" && (p.role !== "MANAGER" || me.role === "OWNER");

  return (
    <>
      <PageHeader title="Staff" sub="Give each person their own login, with only what they need."
        actions={<Button onClick={() => setEditing("new")}><UserPlus /> Add staff</Button>} />
      <div className="mb-5"><Segmented value={tab} onChange={setTab} options={[{ value: "people", label: `People (${staff.length})` }, { value: "shifts", label: "Shifts" }, { value: "activity", label: "Activity" }]} /></div>

      {tab === "people" && starters.length > 0 && (
        <section className="mb-5 rounded-2xl border border-gold-200 bg-gold-50/60 p-5" aria-label="Starter logins">
          <h2 className="font-serif text-lg font-semibold">Your starter logins</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Share these, then change them with the pencil button.</p>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {starters.map((s) => (
              <li key={s.userId} className="rounded-xl border bg-card p-3 text-sm">
                <p className="font-semibold">{s.label}</p>
                <p className="break-all text-muted-foreground">{s.email}</p>
                <p className="mt-1 font-mono font-bold">{s.password}</p>
                <Button size="sm" variant="outline" className="mt-2" onClick={() => navigator.clipboard.writeText(`${s.email}
${s.password}`).then(() => toast("ok", "Copied"))}><Copy /> Copy</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === "people" && (
        <ul className="divide-y rounded-2xl border bg-card shadow-card">
          {staff.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className={cn("flex size-11 items-center justify-center rounded-full bg-cherry-100 font-serif text-lg font-semibold text-cherry-800", !p.isActive && "opacity-40")}>{p.name[0]}</div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{p.name} {p.id === me.id && <span className="text-xs text-muted-foreground">(you)</span>}</p>
                <p className="truncate text-sm text-muted-foreground">{p.email}{p.lastLoginAt ? ` · last seen ${when(p.lastLoginAt)}` : " · never signed in"}</p>
              </div>
              <span className="rounded-full bg-cream-200 px-3 py-1 text-xs font-bold">{title(p)}</span>
              {editable(p) && (
                <div className="flex items-center gap-1">
                  <Switch checked={p.isActive} label={`${p.name} can sign in`} onChange={(v) => run(() => api(`/api/v1/staff/${p.id}`, { method: "PATCH", json: { isActive: v } }), v ? "Access restored" : "Signed out and disabled")} />
                  <Button variant="ghost" size="sm" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}><Pencil /></Button>
                  <Button variant="ghost" size="sm" aria-label={`New password for ${p.name}`} onClick={async () => {
                    if (!window.confirm(`Give ${p.name} a new password? Their current one stops working.`)) return;
                    try { const r = await api<{ email: string; tempPassword: string }>(`/api/v1/staff/${p.id}/reset-password`, { method: "POST" }); setSecret({ email: r.email, password: r.tempPassword }); } catch (e) { toast("err", (e as Error).message); }
                  }}><KeyRound /></Button>
                  <Button variant="ghost" size="sm" aria-label={`Remove ${p.name}`} onClick={() => window.confirm(`Remove ${p.name}? Their history is kept.`) && run(() => api(`/api/v1/staff/${p.id}`, { method: "DELETE" }), "Removed")}><Trash2 /></Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {tab === "shifts" && (
        <div className="overflow-x-auto rounded-2xl border bg-card shadow-card">
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="border-b text-left text-xs tracking-wide text-ink-500 uppercase"><th className="p-3">Who</th><th className="p-3">Started</th><th className="p-3">Ended</th><th className="p-3 text-right">Collected</th><th className="p-3 text-right">Cash expected</th><th className="p-3 text-right">Difference</th></tr></thead>
            <tbody>
              {shifts.map((s) => (
                <tr key={s.id} className="border-b last:border-0">
                  <td className="p-3 font-semibold">{s.name}</td><td className="p-3">{when(s.startedAt)}</td><td className="p-3">{s.endedAt ? when(s.endedAt) : <span className="font-semibold text-success">On shift</span>}</td>
                  <td className="p-3 text-right tabular-nums">{formatINR(s.collectedPaise)}</td><td className="p-3 text-right tabular-nums">{formatINR(s.expectedCashPaise)}</td>
                  <td className={cn("p-3 text-right font-semibold tabular-nums", (s.differencePaise ?? 0) < 0 && "text-destructive")}>{s.differencePaise == null ? "—" : s.differencePaise === 0 ? "Tallied" : `${s.differencePaise > 0 ? "+" : "−"}${formatINR(Math.abs(s.differencePaise))}`}</td>
                </tr>
              ))}
              {!shifts.length && <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">No shifts yet. Staff start theirs from the dashboard home.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === "activity" && (
        <ul className="divide-y rounded-2xl border bg-card shadow-card">
          {activity.map((a) => (
            <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-sm">
              <span><b>{a.action.replace(/[._]/g, " ")}</b> <span className="text-muted-foreground">{Object.entries(a.meta ?? {}).filter(([, v]) => typeof v === "string" || typeof v === "number").slice(0, 3).map(([k, v]) => `${k}: ${v}`).join(" · ")}</span></span>
              <span className="text-xs text-muted-foreground">{a.role?.toLowerCase()}{a.impersonated && " (platform support)"} · {when(a.at)}</span>
            </li>
          ))}
          {!activity.length && <li className="p-8 text-center text-sm text-muted-foreground">Nothing recorded yet.</li>}
        </ul>
      )}

      {editing && (
        <StaffForm key={editing === "new" ? "new" : editing.id} person={editing === "new" ? null : editing} me={me} grantable={grantable}
          onClose={() => setEditing(null)}
          onSaved={(created) => { setEditing(null); if (created) setSecret(created); else toast("ok", "Saved"); router.refresh(); }} />
      )}

      <Modal open={!!secret} onClose={() => setSecret(null)} title="Share this sign-in">
        {secret && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">This password is shown only once. Ask them to change it after signing in.</p>
            <dl className="rounded-xl bg-cream-100 p-4 text-sm">
              <dt className="text-muted-foreground">Email</dt><dd className="mb-2 font-semibold break-all">{secret.email}</dd>
              <dt className="text-muted-foreground">Temporary password</dt><dd className="font-mono text-lg font-bold">{secret.password}</dd>
            </dl>
            <Button className="w-full" onClick={() => navigator.clipboard.writeText(`${secret.email}\n${secret.password}`).then(() => toast("ok", "Copied"))}><Copy /> Copy both</Button>
          </div>
        )}
      </Modal>
    </>
  );
}

function StaffForm({ person, me, grantable, onClose, onSaved }: { person: Person | null; me: { role: string }; grantable: string[]; onClose: () => void; onSaved: (created?: { email: string; password: string }) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [choice, setChoice] = useState<RoleChoice>(person ? (person.role === "MANAGER" ? "MANAGER" : (person.preset as RoleChoice)) : "WAITER");
  const [perms, setPerms] = useState<string[]>(person?.permissions ?? ["orders.view"]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    try {
      const access = choice === "MANAGER" ? { role: "MANAGER" } : { role: "STAFF", preset: choice, permissions: choice === "CUSTOM" ? perms : [] };
      if (person) {
        const email = String(f.get("email") ?? "").trim().toLowerCase();
        const password = String(f.get("password") ?? "");
        await api(`/api/v1/staff/${person.id}`, { method: "PATCH", json: { name: f.get("name"), ...(email && email !== person.email ? { email } : {}), ...(password ? { password } : {}), ...access } });
        onSaved();
      } else {
        const r = await api<{ email: string; tempPassword: string }>("/api/v1/staff", { json: { name: f.get("name"), email: f.get("email"), phone: f.get("phone") || undefined, password: f.get("password") || undefined, ...access } });
        onSaved({ email: r.email, password: r.tempPassword });
      }
    } catch (err) { toast("err", (err as Error).message); setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title={person ? `Edit ${person.name}` : "Add a staff member"}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name"><input name="name" defaultValue={person?.name} required minLength={2} className={inputCls} /></Field>
        {person && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email (their sign-in)"><input name="email" type="email" required defaultValue={person.email} className={inputCls} /></Field>
            <Field label="New password" hint="Leave empty to keep theirs. At least 8 characters."><input name="password" type="text" autoComplete="off" minLength={8} placeholder="••••••••" className={inputCls} /></Field>
          </div>
        )}
        {!person && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email (their sign-in)"><input name="email" type="email" required className={inputCls} /></Field>
            <Field label="Mobile (optional)"><input name="phone" inputMode="tel" className={inputCls} /></Field>
            <Field label="Password (optional)" hint="At least 8 characters. Leave empty and one is made for you." className="sm:col-span-2"><input name="password" type="text" autoComplete="off" minLength={8} className={inputCls} /></Field>
          </div>
        )}
        <Field label="Role" hint={choice === "MANAGER" ? "Managers can do everything except café settings and payment keys." : choice === "CUSTOM" ? "Tick what this person may do." : undefined}>
          <Select value={choice} onChange={(e) => setChoice(e.target.value as RoleChoice)}>
            {ROLES.filter((r) => r.value !== "MANAGER" || me.role === "OWNER").map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </Select>
        </Field>
        {choice === "CUSTOM" && (
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="sr-only">Permissions</legend>
            {grantable.map((p) => (
              <label key={p} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                <input type="checkbox" className="size-4 accent-cherry-600" checked={perms.includes(p)} onChange={(e) => setPerms((s) => (e.target.checked ? [...s, p] : s.filter((x) => x !== p)))} />
                {LABELS[p] ?? p}
              </label>
            ))}
          </fieldset>
        )}
        <Button type="submit" className="w-full" disabled={busy}>{person ? "Save changes" : "Create login"}</Button>
      </form>
    </Modal>
  );
}
