"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputCls, useToast } from "@/components/ui/kit";
import { api } from "@/lib/api-client";

const card = "rounded-2xl border bg-card p-5 shadow-card sm:p-6";

export function MyLogin({ me }: { me: { name: string; email: string; phone: string | null } }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const send = async (e: FormEvent<HTMLFormElement>, path: string, method: "PATCH" | "POST", ok: string, reset?: boolean) => {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    try {
      await api(path, { method, json: Object.fromEntries(new FormData(form)) });
      if (reset) form.reset();
      toast("ok", ok); router.refresh();
    } catch (err) { toast("err", (err as Error).message); } finally { setBusy(false); }
  };

  return (
    <>
      <form onSubmit={(e) => send(e, "/api/v1/me", "PATCH", "Saved")} className={`${card} space-y-4`}>
        <h3 className="font-serif text-xl font-semibold">Your details</h3>
        <Field label="Your name"><input name="name" required minLength={2} maxLength={80} defaultValue={me.name} className={inputCls} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mobile number"><input name="phone" inputMode="tel" defaultValue={me.phone?.replace("+91", "") ?? ""} className={inputCls} /></Field>
          <Field label="Email (you sign in with this)"><input name="email" type="email" required defaultValue={me.email} className={inputCls} /></Field>
        </div>
        <Field label="Current password" hint="Needed only if you change your email or mobile number."><input name="password" type="password" autoComplete="current-password" className={inputCls} /></Field>
        <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Save</Button>
      </form>
      <form onSubmit={(e) => send(e, "/api/v1/me/password", "POST", "Password changed", true)} className={`${card} space-y-4`}>
        <h3 className="font-serif text-xl font-semibold">Change password</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Current password"><input name="current" type="password" required autoComplete="current-password" className={inputCls} /></Field>
          <Field label="New password"><input name="next" type="password" required autoComplete="new-password" className={inputCls} /></Field>
        </div>
        <Button type="submit" disabled={busy}>Change password</Button>
      </form>
    </>
  );
}
