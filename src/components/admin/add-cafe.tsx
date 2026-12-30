"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputCls, Modal } from "@/components/ui/kit";
import { api } from "@/lib/api-client";

/** The platform admin creates a café and its owner's sign-in. */
export function AddCafe() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [made, setMade] = useState<{ email: string; tempPassword: string } | null>(null);
  const close = () => { setOpen(false); setMade(null); setError(""); };

  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus /> Add café</Button>
      <Modal open={open} onClose={close} title={made ? "Share this sign-in" : "Add a café and its owner"}>
        {made ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">The café is approved. This password is shown only once.</p>
            <dl className="rounded-xl bg-cream-100 p-4 text-sm">
              <dt className="text-muted-foreground">Email</dt><dd className="mb-2 font-semibold break-all">{made.email}</dd>
              <dt className="text-muted-foreground">Temporary password</dt><dd className="font-mono text-lg font-bold">{made.tempPassword}</dd>
            </dl>
            <Button className="w-full" onClick={close}>Done</Button>
          </div>
        ) : (
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => {
            e.preventDefault();
            const json = Object.fromEntries(new FormData(e.currentTarget));
            setBusy(true); setError("");
            try { setMade(await api("/api/admin/cafes", { json })); router.refresh(); } catch (err) { setError((err as Error).message); }
            setBusy(false);
          }}>
            <Field label="Café name"><input name="name" required minLength={2} className={inputCls} /></Field>
            <Field label="Area"><input name="locality" required minLength={2} className={inputCls} /></Field>
            <Field label="Owner's name"><input name="ownerName" required minLength={2} className={inputCls} /></Field>
            <Field label="Owner's email"><input name="email" type="email" required className={inputCls} /></Field>
            <Field label="Mobile (optional)"><input name="phone" inputMode="tel" className={inputCls} /></Field>
            <Field label="Number of tables"><input name="tables" type="number" min={0} max={100} defaultValue={0} className={inputCls} /></Field>
            {error && <p role="alert" className="text-sm font-medium text-destructive sm:col-span-2">{error}</p>}
            <Button type="submit" className="sm:col-span-2" disabled={busy}>Create café</Button>
          </form>
        )}
      </Modal>
    </>
  );
}
