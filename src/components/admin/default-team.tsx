"use client";

import { Copy, UsersRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ToastProvider, useToast } from "@/components/ui/kit";
import { api } from "@/lib/api-client";

interface Login { userId: string; label: string; email: string; password: string }

/** Every café gets an owner, a kitchen and a cashier login. This is where the platform checks or restores the last two. */
export function DefaultTeam({ cafeId }: { cafeId: string }) {
  return <ToastProvider><Inner cafeId={cafeId} /></ToastProvider>;
}

function Inner({ cafeId }: { cafeId: string }) {
  const toast = useToast();
  const [logins, setLogins] = useState<Login[] | null>(null);
  const [busy, setBusy] = useState(false);
  const url = `/api/admin/cafes/${cafeId}/default-team`;

  const load = useCallback(async () => { try { setLogins((await api<{ logins: Login[] }>(url)).logins); } catch (e) { toast("err", (e as Error).message); } }, [url, toast]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  const create = async () => {
    setBusy(true);
    try {
      const r = await api<{ created: unknown[]; logins: Login[] }>(url, { method: "POST" });
      setLogins(r.logins);
      toast("ok", r.created.length ? `${r.created.length} login${r.created.length === 1 ? "" : "s"} created` : "Kitchen and cashier logins already exist");
    } catch (e) { toast("err", (e as Error).message); } finally { setBusy(false); }
  };

  return (
    <section className="rounded-xl border bg-card p-6 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-serif text-xl font-semibold"><UsersRound className="size-5 text-cherry-700" /> Default team logins</h2>
          <p className="mt-1 text-sm text-muted-foreground">When a café is approved it gets three logins: the owner, a <b>Kitchen</b> and a <b>Cashier</b>. The owner sees the kitchen and cashier passwords on their Staff screen and can change them. Older café without them? Create them here.</p>
        </div>
        <Button variant="outline" onClick={create} disabled={busy}>Create missing logins</Button>
      </div>
      {logins && (logins.length ? (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {logins.map((l) => (
            <li key={l.userId} className="rounded-lg border bg-cream-50 p-3 text-sm">
              <p className="font-semibold">{l.label}</p>
              <p className="break-all text-muted-foreground">{l.email}</p>
              <p className="mt-1 font-mono font-bold">{l.password}</p>
              <Button size="sm" variant="outline" className="mt-2" onClick={() => navigator.clipboard.writeText(`${l.email}\n${l.password}`).then(() => toast("ok", "Copied"))}><Copy /> Copy</Button>
            </li>
          ))}
        </ul>
      ) : <p className="mt-4 text-sm text-muted-foreground">No unchanged starter passwords. Either the owner already changed them, or the café has its own kitchen and cashier accounts.</p>)}
    </section>
  );
}
