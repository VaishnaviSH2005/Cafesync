"use client";

import { Star } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ReviewForm({ token, rated }: { token: string; rated: boolean }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(rated);

  if (done) return <p role="status" className="mt-4 font-semibold text-green-800">Thank you for your review!</p>;

  const send = async () => {
    setBusy(true); setErr("");
    try {
      const res = await fetch(`/api/public/reviews/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rating, comment }) });
      if (res.ok) setDone(true);
      else setErr((await res.json().catch(() => null))?.error?.message ?? "Couldn't send that. Please try again.");
    } catch { setErr("No connection. Please try again."); }
    finally { setBusy(false); }
  };

  return (
    <>
      <p className="mt-1 text-sm text-muted-foreground">How was your visit?</p>
      <div role="radiogroup" aria-label="Rating" className="mt-4 flex justify-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} role="radio" aria-checked={rating === n} aria-label={`${n} stars`} onClick={() => setRating(n)} className="tap p-1">
            <Star className={cn("size-9", n <= rating ? "fill-amber-400 text-amber-500" : "text-cream-400")} />
          </button>
        ))}
      </div>
      <textarea className="mt-3 w-full rounded-lg border bg-cream-50 p-3 text-base" rows={3} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Anything to tell us? (optional)" aria-label="Comment" />
      {err && <p role="alert" className="mt-2 text-sm font-medium text-cherry-800">{err}</p>}
      <Button size="lg" className="mt-3 w-full" disabled={!rating || busy} onClick={send}>Send review</Button>
    </>
  );
}
