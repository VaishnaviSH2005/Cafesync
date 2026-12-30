import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { reviewPage } from "@/server/reviews";
import { ReviewForm } from "./review-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rate your visit", robots: { index: false, follow: false } };

export default async function ReviewPage({ params }: PageProps<"/review/[token]">) {
  const { token } = await params;
  const data = await reviewPage(token);
  if (!data) notFound();
  return (
    <main className="flex min-h-screen items-center justify-center bg-cream-200 p-4">
      <div className="w-full max-w-sm rounded-2xl border bg-card p-6 text-center shadow-card">
        <h1 className="font-serif text-2xl font-semibold">{data.cafe}</h1>
        <ReviewForm token={token} rated={data.rated} />
      </div>
    </main>
  );
}
