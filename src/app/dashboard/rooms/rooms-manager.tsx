"use client";

import { BedDouble, Download, Loader2, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Empty, Field, inputCls, Modal, PageHeader, ToastProvider, useToast } from "@/components/ui/kit";
import { api } from "@/lib/api-client";

interface Room { id: string; name: string; url: string; busy: boolean; qr: string }

/** "101-110" → 101…110; "101, 102, Suite A" → those names. */
export function parseRooms(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(/[,\n]/).map((p) => p.trim()).filter(Boolean)) {
    const range = /^(\d{1,4})\s*-\s*(\d{1,4})$/.exec(part);
    if (range && Number(range[2]) >= Number(range[1]) && Number(range[2]) - Number(range[1]) < 100) for (let n = Number(range[1]); n <= Number(range[2]); n++) out.push(String(n));
    else out.push(part);
  }
  return out;
}

export function RoomsManager({ rooms }: { rooms: Room[] }) {
  return <ToastProvider><Inner rooms={rooms} /></ToastProvider>;
}

function Inner({ rooms }: { rooms: Room[] }) {
  const router = useRouter();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState<Room | null>(null);
  const [name, setName] = useState("");

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); toast("ok", ok); router.refresh(); return true; }
    catch (e) { toast("err", (e as Error).message); return false; }
    finally { setBusy(false); }
  };
  const names = parseRooms(text);

  return (
    <div>
      <PageHeader title="Rooms" sub={`${rooms.length} room${rooms.length === 1 ? "" : "s"} · room service`}
        actions={<>
          {rooms.length > 0 && <Button variant="outline" onClick={() => window.print()}><Printer /> Print QR codes</Button>}
          <Button onClick={() => setAdding(true)}><Plus /> Add rooms</Button>
        </>} />
      <p className="mb-5 text-sm text-muted-foreground print:hidden">Stick each room&apos;s QR code in the room. A guest scans it and orders food to the room. The order reaches the kitchen like any other, and the bill is kept under the room&apos;s name until it is paid.</p>

      {rooms.length === 0 ? (
        <Empty icon={<BedDouble className="size-6" />} title="No rooms yet" sub="Add your room numbers and we'll make a QR code for each." action={<Button onClick={() => setAdding(true)}><Plus /> Add rooms</Button>} />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 print:grid-cols-3">
          {rooms.map((r) => (
            <li key={r.id} className="rounded-2xl border bg-card p-4 text-center shadow-card print:break-inside-avoid print:shadow-none">
              <h2 className="font-serif text-xl font-semibold">{r.name}</h2>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={r.qr} alt={`QR code for ${r.name}`} className="mx-auto my-2 size-40 rounded-lg border bg-white p-1.5" />
              <p className="text-xs text-muted-foreground print:hidden">{r.busy ? "Has an unpaid bill" : "Free"}</p>
              <p className="hidden text-sm font-semibold print:block">Scan to order room service</p>
              <div className="mt-2 flex justify-center gap-1 print:hidden">
                <a className={buttonVariants({ variant: "outline", size: "sm" })} href={r.qr} download={`${r.name}-qr.png`} aria-label={`Download QR for ${r.name}`}><Download /></a>
                <Button size="sm" variant="outline" aria-label={`Rename ${r.name}`} onClick={() => { setRenaming(r); setName(r.name); }}><Pencil /></Button>
                <Button size="sm" variant="outline" aria-label={`Delete ${r.name}`} disabled={busy}
                  onClick={() => { if (confirm(`Delete ${r.name}? Its printed QR code will stop working.`)) void run(() => api(`/api/v1/rooms/${r.id}`, { method: "DELETE" }), `${r.name} deleted`); }}><Trash2 /></Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={adding} onClose={() => setAdding(false)} title="Add rooms">
        <Field label="Room numbers or names" hint="Type a range like 101-110, or a list like 101, 102, Suite A.">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="101-110" className={`${inputCls} h-auto py-2`} aria-label="Room numbers or names" />
        </Field>
        <p className="mt-2 text-sm text-muted-foreground">{names.length ? `${names.length} room${names.length === 1 ? "" : "s"} will be added.` : "Nothing to add yet."}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setAdding(false)}>Cancel</Button>
          <Button disabled={busy || !names.length} onClick={async () => { if (await run(() => api("/api/v1/rooms", { json: { names } }), "Rooms added")) { setAdding(false); setText(""); } }}>
            {busy && <Loader2 className="animate-spin" />} Add
          </Button>
        </div>
      </Modal>
      <Modal open={!!renaming} onClose={() => setRenaming(null)} title="Rename room">
        <Field label="Name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={30} aria-label="Room name" /></Field>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRenaming(null)}>Cancel</Button>
          <Button disabled={busy || !name.trim()} onClick={async () => { if (renaming && (await run(() => api(`/api/v1/rooms/${renaming.id}`, { method: "PATCH", json: { name } }), "Saved"))) setRenaming(null); }}>Save</Button>
        </div>
      </Modal>
    </div>
  );
}
