"use client";

import { AnimatePresence, motion } from "framer-motion";
import { BellRing, Check, ChefHat, Loader2, Minus, Phone, Plus, Receipt, ShoppingBag, Trash2, UtensilsCrossed, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useGuest, useT } from "@/components/guest";
import { MenuView, type PublicMenuCategory, type PublicMenuItem } from "@/components/menu-view";
import { addLine, cartCount, cartTotal, needsChoices, lineKey, type CartLine } from "@/components/ordering/cart";
import { ItemCustomizer } from "@/components/ordering/item-customizer";
import { Button } from "@/components/ui/button";
import { inputCls } from "@/components/ui/kit";
import { api } from "@/lib/api-client";
import { formatINR } from "@/lib/money";
import { offerSaving } from "@/lib/offers";
import { newKey } from "@/lib/new-key";
import { normalizeIndianPhone } from "@/lib/phone";
import { STATUS_LABEL, type OrderStatus } from "@/lib/order-rules";
import { suggest } from "@/lib/pairings";
import { cn } from "@/lib/utils";
import type { OrderView } from "@/server/orders/core";
import { BillPanel, SettledCard, type Settled } from "./bill-panel";
import { CartOffers, type GuestOffer } from "./cart-offers";
import { CartScreen } from "./cart-screen";

interface Visit { visitId: string | null; orders: OrderView[]; totalPaise: number; requests: string[] }
interface Ordering { enabled: boolean; autoAccept: boolean; requirePhone: boolean; review?: boolean; payFirst?: boolean; minOrderPaise: number; needsLocation: boolean; pausedMessage?: string }
const STEPS: { status: OrderStatus; label: string }[] = [{ status: "NEW", label: "Received" }, { status: "PREPARING", label: "Preparing" }, { status: "READY", label: "Ready" }, { status: "SERVED", label: "Served" }];

const locate = () =>
  new Promise<{ lat: number; lng: number }>((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("no geolocation"));
    navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), reject, { enableHighAccuracy: true, timeout: 10_000 });
  });

export function TableOrdering({ token, menu, ordering, pairings, offers, googleReview }: { token: string; menu: PublicMenuCategory[]; ordering: Ordering; pairings: Record<string, string[]>; offers: GuestOffer[]; googleReview: string | null }) {
  const [applied, setApplied] = useState(false); // the guest tapped "Apply now"
  const storeKey = `cafeos-cart-${token}`;
  const visitKey = `cafeos-visit-${token}`;
  const t = useT();
  const kn = useGuest()?.lang === "kn";
  const [phone, setPhone] = useState("");
  const [known, setKnown] = useState(false); // has this guest given a usable number? (only matters when the café asks for it)
  const [settled, setSettled] = useState<Settled | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [picking, setPicking] = useState<PublicMenuItem | null>(null);
  const [open, setOpen] = useState(false);
  const [visit, setVisit] = useState<Visit | null>(null);
  const [note, setNote] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [flash, setFlash] = useState("");
  const attempt = useRef(newKey()); // same key for retries of one cart; refreshed after success or edits

  // Restore the cart after a refresh so a reload never loses what someone picked.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try { setCart(JSON.parse(localStorage.getItem(storeKey) ?? "[]")); } catch { /* corrupt entry */ }
    const saved = localStorage.getItem("cafeos-phone") ?? "";
    setPhone(saved);
    setKnown(!!normalizeIndianPhone(saved));
    setLoaded(true);
  }, [storeKey]);
  /* eslint-enable react-hooks/set-state-in-effect */
  useEffect(() => { if (loaded) localStorage.setItem(storeKey, JSON.stringify(cart)); }, [cart, loaded, storeKey]);

  const fetchVisit = useCallback(() => api<Visit>(`/api/public/tables/${token}/orders`), [token]);
  // For button handlers: refetch after the guest acts. Offline? Keep what we already show.
  const refresh = useCallback(async () => { try { setVisit(await fetchVisit()); } catch { /* keep current */ } }, [fetchVisit]);

  // Live updates: the server says "something changed", we refetch. Polling is only a safety net.
  useEffect(() => {
    let live = true;
    const load = async () => { try { const v = await fetchVisit(); if (live) setVisit(v); } catch { /* offline */ } };
    load();
    const es = new EventSource(`/api/public/tables/${token}/stream`);
    es.addEventListener("changed", load);
    const poll = setInterval(() => document.visibilityState === "visible" && load(), 20_000);
    return () => { live = false; es.close(); clearInterval(poll); };
  }, [token, fetchVisit]);

  // Remember which visit this phone belongs to, so a paid bill shows its receipt instead of vanishing.
  useEffect(() => {
    if (!visit) return;
    const known = localStorage.getItem(visitKey);
    if (!known) { if (visit.visitId) localStorage.setItem(visitKey, visit.visitId); return; }
    if (known === visit.visitId) return;
    let live = true;
    api<{ state: string; receipt?: string; rated?: boolean; canRate?: boolean }>(`/api/public/tables/${token}/visit/${known}`)
      .then((r) => {
        if (!live) return;
        if (r.state === "settled") setSettled({ visitId: known, receipt: r.receipt!, rated: !!r.rated, canRate: !!r.canRate });
        else if (r.state === "gone") { if (visit.visitId) localStorage.setItem(visitKey, visit.visitId); else localStorage.removeItem(visitKey); }
      })
      .catch(() => { /* offline */ });
    return () => { live = false; };
  }, [visit, token, visitKey]);

  const startAgain = () => { localStorage.removeItem(visitKey); setSettled(null); void refresh(); };

  const inCart = Object.fromEntries(cart.reduce((m, l) => m.set(l.itemId, (m.get(l.itemId) ?? 0) + l.qty), new Map<string, number>()));
  const edit = (next: CartLine[]) => { attempt.current = newKey(); setCart(next); };
  const quickAdd = (item: PublicMenuItem) => {
    if (needsChoices(item)) return setPicking(item);
    edit(addLine(cart, { key: lineKey(item.id, undefined, []), itemId: item.id, name: item.name, modifierIds: [], modifierNames: [], unitPaise: item.pricePaise, qty: 1 }));
  };
  const setQty = (key: string, qty: number) => edit(qty <= 0 ? cart.filter((l) => l.key !== key) : cart.map((l) => (l.key === key ? { ...l, qty: Math.min(20, qty) } : l)));

  const place = async () => {
    setBusy(true); setErr("");
    try {
      const location = ordering.needsLocation ? await locate().catch(() => { throw new Error(t("Please allow location access so we know you're at the café")); }) : undefined;
      await api(`/api/public/tables/${token}/orders`, {
        json: {
          items: cart.map((l) => ({ itemId: l.itemId, variantId: l.variantId, modifierIds: l.modifierIds, quantity: l.qty, note: l.note })),
          note: note.trim() || undefined, guestName: name.trim() || undefined, idempotencyKey: attempt.current,
          guestPhone: phone.trim() || undefined, visitId: localStorage.getItem(visitKey) ?? undefined, location,
        },
      });
      if (phone.trim()) localStorage.setItem("cafeos-phone", phone.trim());
      setCart([]); setNote(""); setOpen(false); attempt.current = newKey();
      if (history.state?.cart) history.back();
      setFlash(t(ordering.payFirst ? "Pay at the counter to start your order." : ordering.autoAccept ? "Order sent to the kitchen!" : "Order sent — waiting for the café to confirm."));
      setTimeout(() => setFlash(""), 5000);
      await refresh();
      document.getElementById("your-orders")?.scrollIntoView({ behavior: "smooth" });
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };

  const service = async (type: "CALL_WAITER" | "REQUEST_BILL" | "PAID_UPI") => {
    const sent = { CALL_WAITER: "A waiter is on the way.", REQUEST_BILL: "Bill requested — someone will bring it shortly.", PAID_UPI: "We've told the staff. They'll confirm your payment." }[type];
    try { await api(`/api/public/tables/${token}/service`, { json: { type } }); setFlash(t(sent)); setTimeout(() => setFlash(""), 5000); await refresh(); }
    catch (e) { setFlash((e as Error).message); }
  };

  // The stepper's "−" takes one off the most recently added version of that dish.
  const removeOne = (item: PublicMenuItem) => {
    const line = cart.findLast((l) => l.itemId === item.id);
    if (line) setQty(line.key, line.qty - 1);
  };
  const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  const hasOrders = (visit?.orders.length ?? 0) > 0;
  // Offers count against the whole table's bill: what is already ordered plus what is in the cart.
  const tablePaise = (visit?.totalPaise ?? 0) + cartTotal(cart);
  const { offer, savingPaise } = offerSaving(offers, tablePaise);
  const ordered = offerSaving(offers, visit?.totalPaise ?? 0);
  const allItems = menu.flatMap((c) => c.items);
  const suggestions = suggest(pairings, cart.map((l) => l.itemId)).map((id) => allItems.find((i) => i.id === id)).filter((i): i is PublicMenuItem => !!i?.isAvailable);
  const billVersion = visit ? `${visit.visitId}:${visit.orders.map((o) => `${o.status}${o.subtotalPaise}`).join()}` : "";

  // The café wants a mobile number first: nothing else shows until the guest has given one.
  if (ordering.requirePhone && !known) {
    // Wait for the saved number to be read first, so returning guests don't see the form flash up.
    return loaded ? <PhoneGate review={ordering.review} initial={phone} onDone={(p) => { localStorage.setItem("cafeos-phone", p); setPhone(p); setKnown(true); }} /> : null;
  }

  return (
    <div className={cn("space-y-8", cart.length > 0 ? "pb-44" : "pb-28")}>
      <AnimatePresence>
        {flash && <motion.p initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="status" className="fixed inset-x-4 top-4 z-40 mx-auto max-w-md rounded-xl bg-green-700 px-4 py-3 text-center text-sm font-semibold text-white shadow-xl">{flash}</motion.p>}
      </AnimatePresence>

      {!ordering.enabled && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">{ordering.pausedMessage || t("This café isn't taking orders from tables right now — please ask a member of staff. You can still browse the menu.")}</p>
      )}

      {settled && <SettledCard token={token} visit={settled} onNewOrder={startAgain} googleReview={googleReview} />}

      {hasOrders && (
        <section id="your-orders" className="scroll-mt-4">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-serif text-2xl font-semibold">{t("Your orders")}</h2>
            <p className="text-sm text-muted-foreground">{t("Running total")} <b className="text-foreground">{formatINR(visit!.totalPaise - ordered.savingPaise)}</b>{ordered.savingPaise > 0 && <span className="ml-1 font-semibold text-green-700">({ordered.offer!.title}: −{formatINR(ordered.savingPaise)})</span>}</p>
          </div>
          <ul className="space-y-3">{visit!.orders.map((o) => <OrderCard key={o.id} o={o} payFirst={ordering.payFirst} />)}</ul>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => service("CALL_WAITER")} disabled={visit!.requests.includes("CALL_WAITER")}><BellRing /> {t(visit!.requests.includes("CALL_WAITER") ? "Waiter called" : "Call waiter")}</Button>
            <Button variant="outline" onClick={() => service("REQUEST_BILL")} disabled={visit!.requests.includes("REQUEST_BILL")}><Receipt /> {t(visit!.requests.includes("REQUEST_BILL") ? "Bill requested" : "Request bill")}</Button>
          </div>
          <div className="mt-5"><BillPanel token={token} version={billVersion} onPaid={() => void refresh()} claimed={visit!.requests.includes("PAID_UPI")} onClaim={() => void service("PAID_UPI")} /></div>
        </section>
      )}

      <section id="menu" className="scroll-mt-2">
        <h2 className="mb-3 font-serif text-2xl font-semibold">{t(ordering.enabled ? "Order from the menu" : "Menu")}</h2>
        <MenuView app menu={menu} onAdd={ordering.enabled ? quickAdd : undefined} onRemove={removeOne} inCart={inCart} />
      </section>

      <AnimatePresence>
        {cart.length > 0 && !open && (
          <motion.button initial={{ y: 80 }} animate={{ y: 0 }} exit={{ y: 80 }} onClick={() => setOpen(true)}
            className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 mx-auto flex h-14 max-w-xl items-center justify-between rounded-2xl bg-green-700 px-4 text-white shadow-2xl active:scale-[0.98]">
            <span className="text-left leading-tight"><span className="block text-xs font-semibold opacity-90">{t(cartCount(cart) === 1 ? "{n} item" : "{n} items", { n: cartCount(cart) })}</span><span className="block text-base font-bold">{formatINR(cartTotal(cart))}</span></span>
            <span className="flex items-center gap-2 text-base font-bold">{t("View cart")} <ShoppingBag className="size-5" /></span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* App-style bottom bar */}
      <nav aria-label={t("Menu")} className="fixed inset-x-0 bottom-0 z-30 border-t bg-card pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid h-16 max-w-xl grid-cols-3 text-xs font-bold">
          <button type="button" onClick={() => goTo("menu")} className="flex flex-col items-center justify-center gap-1"><UtensilsCrossed className="size-5" />{t("Menu")}</button>
          <button type="button" onClick={() => goTo("your-orders")} disabled={!hasOrders} className="relative flex flex-col items-center justify-center gap-1 disabled:opacity-40">
            <Receipt className="size-5" />{t("Orders")}
            {hasOrders && <span className="absolute top-2 left-1/2 ml-2 rounded-full bg-cherry-600 px-1.5 text-[10px] text-white">{visit!.orders.length}</span>}
          </button>
          <button type="button" onClick={() => service("CALL_WAITER")} disabled={visit?.requests.includes("CALL_WAITER")} className="flex flex-col items-center justify-center gap-1 disabled:opacity-40"><BellRing className="size-5" />{t("Waiter")}</button>
        </div>
      </nav>

      <ItemCustomizer item={picking} onClose={() => setPicking(null)} onAdd={(l) => edit(addLine(cart, l))} />

      <AnimatePresence>
        {open && (
          <CartScreen onClose={() => setOpen(false)} footer={
            <>
              {err && <p role="alert" className="rounded-lg bg-cherry-50 px-4 py-2.5 text-sm font-medium text-cherry-800">{err}</p>}
              <Button size="lg" className="h-14 w-full justify-between" onClick={place} disabled={busy || cart.length === 0 || (ordering.requirePhone && !phone.trim())}>
                <span className="text-lg">{formatINR(applied && savingPaise > 0 ? tablePaise - savingPaise : cartTotal(cart))}</span>
                <span className="flex items-center gap-2">{busy ? <Loader2 className="animate-spin" /> : <Check />} {t("Place order")}</span>
              </Button>
            </>
          }>
            {cart.length === 0 && <p className="py-10 text-center text-muted-foreground">{t("Your cart is empty.")}</p>}
            {cart.length > 0 && (
              <ul className="divide-y rounded-2xl border bg-card px-3">
                {cart.map((l) => (
                  <li key={l.key} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{l.name}{l.variantName ? <span className="font-normal text-muted-foreground"> · {l.variantName}</span> : null}</p>
                      {l.modifierNames.length > 0 && <p className="text-xs text-muted-foreground">{l.modifierNames.join(", ")}</p>}
                      {l.note && <p className="text-xs italic text-muted-foreground">“{l.note}”</p>}
                    </div>
                    <div className="inline-flex h-11 shrink-0 items-center rounded-lg border-2 border-cherry-600 font-bold text-cherry-700">
                      <button type="button" aria-label={`Less ${l.name}`} className="flex h-full w-10 items-center justify-center active:bg-cherry-50" onClick={() => setQty(l.key, l.qty - 1)}>{l.qty === 1 ? <Trash2 className="size-4" /> : <Minus className="size-4" />}</button>
                      <span className="w-6 text-center">{l.qty}</span>
                      <button type="button" aria-label={`More ${l.name}`} className="flex h-full w-10 items-center justify-center active:bg-cherry-50" onClick={() => setQty(l.key, l.qty + 1)}><Plus className="size-4" /></button>
                    </div>
                    <p className="w-16 shrink-0 text-right text-sm font-semibold">{formatINR(l.unitPaise * l.qty)}</p>
                  </li>
                ))}
              </ul>
            )}
            {suggestions.length > 0 && (
              <div className="rounded-2xl border bg-card p-3">
                <p className="mb-2 text-sm font-bold">{t("Goes well with")}</p>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((i) => (
                    <button key={i.id} type="button" onClick={() => quickAdd(i)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 border-cherry-200 px-3 text-sm font-semibold active:border-cherry-600">
                      <Plus className="size-3.5" /> {(kn && i.nameKn) || i.name} · {formatINR(i.pricePaise)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <CartOffers offers={offers} bestId={offer?.id} subtotalPaise={tablePaise} applied={applied} onApply={() => setApplied(true)} />
            <div className="space-y-2 rounded-2xl border bg-card p-3">
              <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={15} inputMode="tel" autoComplete="tel" required={ordering.requirePhone}
                placeholder={t(ordering.requirePhone ? "Mobile number" : "Mobile number (optional)")} aria-label={t("Mobile number")} />
              <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="name" placeholder={t("Your name (optional)")} aria-label={t("Your name (optional)")} />
              <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder={t("Note for the kitchen (optional)")} aria-label={t("Note for the kitchen (optional)")} />
            </div>
            <div className="rounded-2xl border bg-card p-3 text-sm">
              <p className="mb-2 font-bold">{t("Bill details")}</p>
              <dl className="space-y-1">
                <div className="flex justify-between"><dt>{t(hasOrders && applied && savingPaise > 0 ? "Table total with this order" : "Items")}</dt><dd>{formatINR(applied && savingPaise > 0 ? tablePaise : cartTotal(cart))}</dd></div>
                {applied && savingPaise > 0 && <div className="flex justify-between font-semibold text-green-700"><dt>{offer!.title}</dt><dd>−{formatINR(savingPaise)}</dd></div>}
              </dl>
              <p className="mt-2 text-xs text-muted-foreground">{t("Taxes are added to the final bill. You pay at the end of your visit.")}</p>
            </div>
          </CartScreen>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Shown right after the scan when the café asks every guest for a mobile number. */
function PhoneGate({ review, initial, onDone }: { review?: boolean; initial: string; onDone: (phone: string) => void }) {
  const t = useT();
  const [value, setValue] = useState(initial);
  const [err, setErr] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!normalizeIndianPhone(value)) return setErr(t("Enter a valid 10-digit mobile number"));
    onDone(value.trim());
  };
  return (
    <form onSubmit={submit} className="mx-auto max-w-md rounded-2xl border bg-card p-6 text-center shadow-card">
      <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-cherry-50 text-cherry-700"><Phone className="size-6" /></span>
      <h2 className="mt-3 font-serif text-2xl font-semibold">{t("Enter your mobile number")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("This café asks for your number before you order, so they can reach you about your order.")}{review && ` ${t("After you pay, they will send a review link on WhatsApp.")}`}</p>
      <input className={cn(inputCls, "mt-4 text-center text-lg tracking-wide")} value={value} onChange={(e) => { setValue(e.target.value); setErr(""); }} maxLength={15} inputMode="tel" autoComplete="tel" autoFocus
        placeholder="98xxxxxxxx" aria-label={t("Mobile number")} aria-invalid={!!err} />
      {err && <p role="alert" className="mt-2 text-sm font-medium text-cherry-800">{err}</p>}
      <Button type="submit" size="lg" className="mt-4 w-full" disabled={!value.trim()}>{t("Continue")}</Button>
    </form>
  );
}

function OrderCard({ o, payFirst }: { o: OrderView; payFirst?: boolean }) {
  const t = useT();
  const cancelled = o.status === "CANCELLED";
  const pending = o.status === "PENDING_CONFIRMATION";
  const at = STEPS.findIndex((s) => s.status === o.status);
  return (
    <li className={cn("rounded-2xl border bg-card p-4 shadow-card", cancelled && "opacity-70")}>
      <div className="flex items-center justify-between gap-3">
        <p className="font-serif text-lg font-semibold">{t("Order #{n}", { n: o.orderNo })}</p>
        <span className={cn("rounded-full px-3 py-1 text-xs font-bold", cancelled ? "bg-cream-300 text-ink-500" : pending ? "bg-amber-100 text-amber-900" : o.status === "READY" ? "bg-green-100 text-green-800" : "bg-cherry-50 text-cherry-800")}>{t(STATUS_LABEL[o.status as OrderStatus])}</span>
      </div>
      {!cancelled && !pending && (
        <ol className="my-4 flex items-center" aria-label="Order progress">
          {STEPS.map((s, i) => (
            <li key={s.status} className="flex flex-1 items-center last:flex-none">
              <span className="flex flex-col items-center gap-1">
                <span className={cn("flex size-7 items-center justify-center rounded-full text-xs font-bold transition-colors", i <= at ? "bg-cherry-600 text-white" : "bg-cream-300 text-ink-400", i === at && o.status !== "SERVED" && "ring-4 ring-cherry-100")}>
                  {i < at || o.status === "SERVED" ? <Check className="size-4" /> : i === at ? <ChefHat className="size-4" /> : i + 1}
                </span>
                <span className={cn("text-[11px] font-semibold", i <= at ? "text-cherry-800" : "text-ink-400")}>{t(s.label)}</span>
              </span>
              {i < STEPS.length - 1 && <span className={cn("mx-1 mb-5 h-0.5 flex-1", i < at ? "bg-cherry-600" : "bg-cream-300")} />}
            </li>
          ))}
        </ol>
      )}
      {pending && <p className="my-3 text-sm text-muted-foreground">{t(payFirst ? "Pay at the counter to start your order." : "The café will confirm your order shortly.")}</p>}
      {cancelled && <p className="my-3 flex items-center gap-1.5 text-sm text-muted-foreground"><X className="size-4" /> {o.cancelReason || t("This order was cancelled.")}</p>}
      <ul className="space-y-1 text-sm">
        {o.items.map((i) => (
          <li key={i.id} className="flex justify-between gap-3">
            <span className="min-w-0"><b>{i.quantity}×</b> {i.name}{i.variant ? ` (${i.variant})` : ""}{i.modifiers.length ? <span className="text-muted-foreground"> · {i.modifiers.join(", ")}</span> : null}</span>
            <span className="shrink-0 text-muted-foreground">{formatINR(i.lineTotalPaise)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><UtensilsCrossed className="size-3" /> {new Date(o.createdAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</p>
    </li>
  );
}
