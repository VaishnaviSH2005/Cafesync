"use client";

import { Loader2, Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputCls, Modal } from "@/components/ui/kit";
import { api } from "@/lib/api-client";

const FIELDS = [
  ["name", "Café name"], ["tagline", "Tagline"], ["addressLine", "Street address"], ["locality", "Area"], ["landmark", "Landmark"], ["city", "City"], ["pincode", "PIN code"],
  ["cafePhone", "Café phone"], ["cafeEmail", "Café email"], ["fssai", "FSSAI"], ["gstin", "GSTIN"], ["pan", "PAN"],
  ["ownerName", "Owner name"], ["ownerEmail", "Owner email (sign-in)"], ["ownerPhone", "Owner mobile (sign-in)"],
] as const;

export type CafeDetails = Record<(typeof FIELDS)[number][0], string>;

export function EditCafe({ cafeId, value }: { cafeId: string; value: CafeDetails }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await api(`/api/admin/cafes/${cafeId}`, { method: "PATCH", json: Object.fromEntries(new FormData(e.currentTarget)) });
      setOpen(false); router.refresh();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  return (
    <>
      <Button type="button" variant="outline" onClick={() => { setError(""); setOpen(true); }}><Pencil /> Edit details</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Edit café details">
        <form onSubmit={save} className="space-y-4">
          <div className="grid max-h-[60vh] gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
            {FIELDS.map(([k, label]) => <Field key={k} label={label}><input name={k} defaultValue={value[k]} className={inputCls} /></Field>)}
          </div>
          {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
          <Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />} Save changes</Button>
        </form>
      </Modal>
    </>
  );
}
