"use client";

import { Check, Tag } from "lucide-react";
import { useT } from "@/components/guest";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/lib/money";
import { offerSummary, type OfferRule } from "@/lib/offers";

export type GuestOffer = OfferRule & { id: string; title: string };

/**
 * The café's offers, inside the order. Only the one that saves the most can be applied, because
 * that is the one the bill will use.
 */
export function CartOffers({ offers, bestId, subtotalPaise, applied, onApply }: { offers: GuestOffer[]; bestId?: string; subtotalPaise: number; applied: boolean; onApply: () => void }) {
  const t = useT();
  if (!offers.length) return null;
  return (
    <ul aria-label={t("Offers")} className="space-y-2">
      {offers.map((o) => (
        <li key={o.id} className="flex items-center gap-3 rounded-xl border-2 border-dashed border-cherry-300 bg-cherry-50 px-3.5 py-2.5 text-ink-900">
          <Tag aria-hidden className="size-5 shrink-0 text-cherry-600" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{o.title}</p>
            <p className="text-xs text-muted-foreground">
              {subtotalPaise < o.minOrderPaise ? `Add ${formatINR(o.minOrderPaise - subtotalPaise)} more to use this` : o.id !== bestId ? "Your other offer saves more" : offerSummary(o)}
            </p>
          </div>
          {o.id === bestId && (applied
            ? <span className="flex shrink-0 items-center gap-1 text-sm font-bold text-green-700"><Check className="size-4" />{t("Applied")}</span>
            : <Button type="button" size="sm" className="shrink-0" onClick={onApply}>{t("Apply now")}</Button>)}
        </li>
      ))}
    </ul>
  );
}
