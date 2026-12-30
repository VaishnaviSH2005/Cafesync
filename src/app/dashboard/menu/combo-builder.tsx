"use client";

import { Check, LayoutGrid, Loader2, Plus, Trash2, UtensilsCrossed } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputCls, Modal, useToast } from "@/components/ui/kit";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";

interface Dish { id: string; name: string; diet: "VEG" | "NON_VEG" | "EGG" }
interface Category { id: string; name: string; items: Dish[] }
interface Step { name: string; pick: number; dishes: string[] }

const TEMPLATES = [
  { id: "meal", title: "Meal deal", sub: "Main + side + drink", icon: UtensilsCrossed, steps: ["Main", "Side", "Drink"].map((name) => ({ name, pick: 1, dishes: [] })) },
  { id: "two", title: "Pick any 2", sub: "Guest picks two", icon: LayoutGrid, steps: [{ name: "Pick 2", pick: 2, dishes: [] }] },
  { id: "custom", title: "Custom", sub: "Your own steps", icon: Plus, steps: [{ name: "Choose", pick: 1, dishes: [] }] },
] as const;

/**
 * A combo is an ordinary dish at one price whose "choose one" steps are add-on groups costing nothing,
 * so ordering, the kitchen ticket and the bill all work as they already do.
 */
export function ComboBuilder({ categories, onClose, onDone }: { categories: Category[]; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const home = categories.find((c) => c.name.toLowerCase() === "combos");
  const sources = categories.filter((c) => c.id !== home?.id && c.items.length);
  const all = sources.flatMap((c) => c.items);

  const change = (i: number, patch: Partial<Step>) => setSteps((s) => s!.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const ready = !!steps && !!name.trim() && Number(price) > 0 && steps.every((s) => s.name.trim() && s.dishes.length >= s.pick);

  const save = async () => {
    setBusy(true);
    try {
      const categoryId = home?.id ?? (await api<{ id: string }>("/api/v1/menu/categories", { json: { name: "Combos" } })).id;
      const groups: string[] = [];
      for (const s of steps!) {
        const g = await api<{ id: string }>("/api/v1/menu/modifier-groups", {
          json: {
            name: `${name.trim()} · ${s.name.trim()}`.slice(0, 50), minSelect: s.pick, maxSelect: s.pick,
            modifiers: s.dishes.map((id) => ({ name: all.find((d) => d.id === id)!.name.slice(0, 50), dishId: id, pricePaise: 0 })),
          },
        });
        groups.push(g.id);
      }
      const chosen = all.filter((d) => steps!.some((s) => s.dishes.includes(d.id)));
      const diet = chosen.some((d) => d.diet === "NON_VEG") ? "NON_VEG" : chosen.some((d) => d.diet === "EGG") ? "EGG" : "VEG";
      await api("/api/v1/menu/items", { json: { categoryId, name: name.trim(), pricePaise: Math.round(Number(price) * 100), diet, modifierGroupIds: groups } });
      toast("ok", `${name.trim()} is on the menu`);
      onDone(); onClose();
    } catch (e) { toast("err", (e as Error).message); } finally { setBusy(false); }
  };

  return (
    <Modal open wide onClose={onClose} title="New combo">
      {!steps ? (
        <div className="grid gap-3 sm:grid-cols-3">
          {TEMPLATES.map((t) => (
            <button key={t.id} type="button" onClick={() => setSteps(t.steps.map((s) => ({ ...s, dishes: [] })))}
              className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-6 hover:border-cherry-600">
              <t.icon className="size-7 text-cherry-700" />
              <span className="font-semibold">{t.title}</span>
              <span className="text-sm text-muted-foreground">{t.sub}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
            <Field label="Combo name"><input className={inputCls} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Lunch combo" /></Field>
            <Field label="Price (₹)"><input className={inputCls} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))} /></Field>
          </div>
          {steps.map((s, i) => (
            <fieldset key={i} className="rounded-2xl border p-4">
              <div className="mb-3 flex items-center gap-2">
                <input className={cn(inputCls, "max-w-48")} value={s.name} maxLength={30} onChange={(e) => change(i, { name: e.target.value })} aria-label={`Step ${i + 1} name`} />
                <span className="text-sm text-muted-foreground">tap {s.pick === 1 ? "the choices" : "at least 2"}</span>
                {steps.length > 1 && <Button size="sm" variant="ghost" className="ml-auto" aria-label={`Remove ${s.name}`} onClick={() => setSteps(steps.filter((_, k) => k !== i))}><Trash2 /></Button>}
              </div>
              <div className="max-h-44 space-y-2 overflow-y-auto">
                {sources.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center gap-2">
                    <span className="w-full text-xs font-bold tracking-wide text-muted-foreground uppercase">{c.name}</span>
                    {c.items.map((d) => {
                      const on = s.dishes.includes(d.id);
                      return (
                        <button key={d.id} type="button" aria-pressed={on} onClick={() => change(i, { dishes: on ? s.dishes.filter((x) => x !== d.id) : [...s.dishes, d.id].slice(0, 30) })}
                          className={cn("inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold", on ? "border-cherry-600 bg-cherry-600 text-white" : "bg-card")}>
                          {on && <Check className="size-4" />}{d.name}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="flex flex-wrap justify-between gap-3">
            <Button variant="outline" disabled={steps.length >= 6} onClick={() => setSteps([...steps, { name: "Choose", pick: 1, dishes: [] }])}><Plus /> Step</Button>
            <Button onClick={save} disabled={busy || !ready}>{busy ? <Loader2 className="animate-spin" /> : <Check />} Add combo</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
