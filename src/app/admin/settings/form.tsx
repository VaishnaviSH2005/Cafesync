"use client";

import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputCls, PageHeader, useToast } from "@/components/ui/kit";
import { api } from "@/lib/api-client";
import type { PlatformSettings } from "@/schemas/team";

export function SettingsForm({ initial }: { initial: PlatformSettings }) {
  const router = useRouter();
  const toast = useToast();
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    try {
      await api("/api/admin/settings", { method: "PUT", json: { name: f.name, supportEmail: f.supportEmail, supportPhone: f.supportPhone, gstin: f.gstin, invoiceTaxBps: Math.round(Number(f.tax) * 100), signupsOpen: f.signupsOpen === "on", signupsClosedMessage: f.signupsClosedMessage } });
      toast("ok", "Saved"); router.refresh();
    } catch (err) { toast("err", (err as Error).message); }
  };
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Platform settings" sub="Your brand and the details used on invoices you raise to cafés." />
      <form onSubmit={save} className="space-y-4 rounded-2xl border bg-card p-6 shadow-card">
        <Field label="Platform name"><input name="name" defaultValue={initial.name} required minLength={2} className={inputCls} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Support email"><input name="supportEmail" type="email" defaultValue={initial.supportEmail} className={inputCls} /></Field>
          <Field label="Support phone"><input name="supportPhone" defaultValue={initial.supportPhone} className={inputCls} /></Field>
          <Field label="Your GSTIN"><input name="gstin" defaultValue={initial.gstin} maxLength={15} className={inputCls} /></Field>
          <Field label="GST on your invoices (%)"><input name="tax" type="number" min={0} max={28} step="0.01" defaultValue={initial.invoiceTaxBps / 100} className={inputCls} /></Field>
        </div>
        <label className="flex items-center justify-between gap-4 border-t pt-4 text-sm font-semibold">
          <span>Allow new cafés to register<span className="block font-normal text-muted-foreground">Off: the sign-up page is closed. You can still add a café yourself.</span></span>
          <input name="signupsOpen" type="checkbox" defaultChecked={initial.signupsOpen} className="size-5 accent-cherry-600" />
        </label>
        <Field label="Message while sign-ups are closed"><input name="signupsClosedMessage" maxLength={200} defaultValue={initial.signupsClosedMessage} className={inputCls} /></Field>
        <Button type="submit">Save settings</Button>
      </form>
    </div>
  );
}
