"use client";

import { ArrowLeft, Check, Loader2, ShoppingBag, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MenuView, type PublicMenuCategory, type PublicMenuItem } from "@/components/menu-view";
import { addLine, cartCount, cartTotal, lineKey, needsChoices, type CartLine } from "@/components/ordering/cart";
import { ItemCustomizer } from "@/components/ordering/item-customizer";
import { buttonVariants, Button } from "@/components/ui/button";
import { inputCls, PageHeader, Select, ToastProvider, useToast } from "@/components/ui/kit";
import { api } from "@/lib/api-client";
import { formatINR } from "@/lib/money";

interface Slot { id: string; number: number; label: string | null; kind: "DINE_IN" | "TAKEAWAY" | "ROOM"; floor?: string | null }
const slotName = (t: Slot) => `${t.label?.trim() || `Table ${t.number}`}${t.floor ? ` · ${t.floor}` : ""}`;

export function NewOrder(props: { tables: Slot[]; menu: PublicMenuCategory[] }) {
  return <ToastProvider><Inner {...props} /></ToastProvider>;
}

/**
 * Taking an order for a guest. A page of its own: the menu has the whole width and scrolls with the page,
 * and the order stays in view beside it. Picking a table, token or room is optional: with none chosen the
 * order gets a "Counter" slot with its own bill.
 */
function Inner({ tables, menu }: { tables: Slot[]; menu: PublicMenuCategory[] }) {
  const router = useRouter();
  const toast = useToast();
  const [tableId, setTableId] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [picking, setPicking] = useState<PublicMenuItem | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const quick = (item: PublicMenuItem) => needsChoices(item)
    ? setPicking(item)
    : setCart((c) => addLine(c, { key: lineKey(item.id, undefined, []), itemId: item.id, name: item.name, modifierIds: [], modifierNames: [], unitPaise: item.pricePaise, qty: 1 }));
  const inCart = Object.fromEntries(cart.reduce((m, l) => m.set(l.itemId, (m.get(l.itemId) ?? 0) + l.qty), new Map<string, number>()));
  const group = (kind: Slot["kind"]) => tables.filter((t) => t.kind === kind);

  const send = async () => {
    setBusy(true);
    try {
      await api("/api/v1/orders", { json: { tableId: tableId || undefined, note: note.trim() || undefined, items: cart.map((l) => ({ itemId: l.itemId, variantId: l.variantId, modifierIds: l.modifierIds, quantity: l.qty, note: l.note })) } });
      router.push("/dashboard/orders");
      router.refresh();
    } catch (e) { toast("err", (e as Error).message); setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="New order" sub="Add dishes, then send the order to the kitchen."
        actions={<Link href="/dashboard/orders" className={buttonVariants({ variant: "outline" })}><ArrowLeft /> Back to orders</Link>} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="pb-24 lg:pb-0"><MenuView menu={menu} onAdd={quick} inCart={inCart} wide /></div>
        <aside id="new-order-cart" className="flex scroll-mt-4 flex-col gap-3 rounded-2xl border bg-card p-5 shadow-card lg:sticky lg:top-20 lg:max-h-[calc(100vh-6.5rem)]">
          <h2 className="font-serif text-xl font-semibold">This order</h2>
          <div>
            <label htmlFor="new-order-table" className="mb-1 block text-sm font-semibold">Table <span className="font-normal text-muted-foreground">(optional)</span></label>
            <Select id="new-order-table" value={tableId} onChange={(e) => setTableId(e.target.value)}>
              <option value="">No table (counter / takeaway)</option>
              {group("DINE_IN").length > 0 && <optgroup label="Tables">{group("DINE_IN").map((t) => <option key={t.id} value={t.id}>{slotName(t)}</option>)}</optgroup>}
              {group("ROOM").length > 0 && <optgroup label="Rooms">{group("ROOM").map((t) => <option key={t.id} value={t.id}>{slotName(t)}</option>)}</optgroup>}
              {group("TAKEAWAY").length > 0 && <optgroup label="Takeaway tokens">{group("TAKEAWAY").map((t) => <option key={t.id} value={t.id}>{slotName(t)}</option>)}</optgroup>}
            </Select>
          </div>
          <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto text-sm">
            {cart.length === 0 && <li className="py-8 text-center text-muted-foreground">Tap “Add” on a dish.</li>}
            {cart.map((l) => (
              <li key={l.key} className="flex items-start justify-between gap-2 rounded-lg border bg-cream-50 px-3 py-2">
                <span className="min-w-0"><b>{l.qty}×</b> {l.name}{l.variantName ? ` (${l.variantName})` : ""}{l.modifierNames.length ? <span className="block text-xs text-muted-foreground">{l.modifierNames.join(", ")}</span> : null}{l.note && <span className="block text-xs italic">“{l.note}”</span>}</span>
                <button aria-label={`Remove ${l.name}`} className="tap text-ink-400 hover:text-destructive" onClick={() => setCart((c) => c.filter((x) => x.key !== l.key))}><Trash2 className="size-4" /></button>
              </li>
            ))}
          </ul>
          <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Note for the kitchen" aria-label="Note for the kitchen" />
          <div className="flex justify-between font-bold"><span>{cartCount(cart)} item{cartCount(cart) === 1 ? "" : "s"}</span><span>{formatINR(cartTotal(cart))}</span></div>
          <Button size="lg" onClick={send} disabled={busy || cart.length === 0}>{busy ? <Loader2 className="animate-spin" /> : <Check />} {tableId ? "Send to kitchen" : "Place order (no table)"}</Button>
        </aside>
      </div>

      {cart.length > 0 && (
        <a href="#new-order-cart" className="fixed inset-x-4 bottom-4 z-30 flex h-14 items-center justify-between rounded-2xl bg-cherry-600 px-5 font-semibold text-white shadow-2xl lg:hidden">
          <span className="flex items-center gap-2"><ShoppingBag className="size-5" /> Review order · {cartCount(cart)}</span><span>{formatINR(cartTotal(cart))}</span>
        </a>
      )}
      <ItemCustomizer item={picking} onClose={() => setPicking(null)} onAdd={(l) => setCart((c) => addLine(c, l))} />
    </div>
  );
}
