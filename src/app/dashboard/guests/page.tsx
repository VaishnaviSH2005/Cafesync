import type { Metadata } from "next";
import { ToastProvider } from "@/components/ui/kit";
import { requirePage } from "@/server/auth/page-guard";
import { runWithTenant } from "@/server/db/context";
import { listFeedback } from "@/server/owner/care";
import { Guests } from "./guests";

export const metadata: Metadata = { title: "Reviews" };
export const dynamic = "force-dynamic";

export default async function GuestsPage() {
  const p = await requirePage({ permission: ["customers.view", "feedback.reply"] });
  const feedback = await runWithTenant({ cafeId: p.cafeId!, actorType: "user", actorId: p.userId }, listFeedback);
  return (
    <ToastProvider>
      <Guests feedback={JSON.parse(JSON.stringify(feedback))} canReply={p.permissions.has("feedback.reply")} />
    </ToastProvider>
  );
}
