"use client";

import { MessageSquareText, Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Empty, inputCls, PageHeader, useToast } from "@/components/ui/kit";
import { api } from "@/lib/api-client";

interface Feedback { average: number | null; count: number; reviews: { id: string; rating: number; comment: string | null; reply: string | null; at: string; table: number | null; guest: string | null }[] }

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export function Guests({ feedback, canReply }: { feedback: Feedback; canReply: boolean }) {
  return (
    <>
      <PageHeader title="Reviews" sub={feedback.average ? `${feedback.average} ★ from ${feedback.count} rating${feedback.count === 1 ? "" : "s"}` : "No ratings yet"} />
      {feedback.reviews.length ? (
        <ul className="space-y-3">{feedback.reviews.map((r) => <Review key={r.id} review={r} canReply={canReply} />)}</ul>
      ) : (
        <Empty icon={<MessageSquareText />} title="No reviews yet" sub="Guests can rate their visit from the table menu after ordering." />
      )}
    </>
  );
}

function Review({ review: r, canReply }: { review: Feedback["reviews"][number]; canReply: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  return (
    <li className="rounded-2xl border bg-card p-4 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex gap-0.5" aria-label={`${r.rating} out of 5 stars`}>{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={n <= r.rating ? "size-4 fill-amber-500 text-amber-500" : "size-4 text-cream-400"} />)}</span>
        <span className="text-xs text-muted-foreground">{[r.guest, r.table != null && `Table ${r.table}`, day(r.at)].filter(Boolean).join(" · ")}</span>
      </div>
      {r.comment && <p className="mt-2">{r.comment}</p>}
      {r.reply && <p className="mt-2 border-l-2 border-cherry-300 pl-3 text-sm text-muted-foreground"><b className="text-foreground">Your note:</b> {r.reply}</p>}
      {canReply && !r.reply && (open ? (
        <form className="mt-3 flex gap-2" onSubmit={async (e) => {
          e.preventDefault();
          try { await api(`/api/v1/feedback/${r.id}`, { method: "PATCH", json: { reply: text } }); toast("ok", "Saved"); router.refresh(); } catch (err) { toast("err", (err as Error).message); }
        }}>
          <input value={text} onChange={(e) => setText(e.target.value)} required maxLength={500} aria-label="Reply" className={inputCls} placeholder="What did you do about it?" />
          <Button type="submit">Save</Button>
        </form>
      ) : <button onClick={() => setOpen(true)} className="tap mt-2 text-sm font-semibold text-primary hover:underline">Add a reply note</button>)}
    </li>
  );
}
