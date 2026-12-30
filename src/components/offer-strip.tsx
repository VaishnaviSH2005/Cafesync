import { Tag } from "lucide-react";
import { offerSummary, type OfferRule } from "@/lib/offers";

export function OfferStrip({ offers }: { offers: (OfferRule & { id: string; title: string; details: string | null; endsOn: string })[] }) {
  if (!offers.length) return null;
  return (
    <ul aria-label="Offers" className="mx-auto max-w-3xl space-y-2 px-4 pt-4">
      {offers.map((o) => (
        <li key={o.id} className="flex gap-3 rounded-xl border-2 border-dashed border-cherry-300 bg-cherry-50 px-4 py-3 text-ink-900">
          <Tag aria-hidden className="mt-0.5 size-5 shrink-0 text-cherry-600" />
          <div>
            <p className="font-serif text-lg font-semibold">{o.title}</p>
            <p className="text-sm">{offerSummary(o)}, till {new Date(o.endsOn).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}. It comes off your bill.</p>
            {o.details && <p className="text-sm text-muted-foreground">{o.details}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
