import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { googleReviewLink } from "@/lib/google-review";
import { OfferStrip } from "@/components/offer-strip";
import { liveOffers } from "@/server/platform/offers";
import { findPublicCafe, publicCafePage } from "@/server/platform/public-cafe";
import { PublicCafe } from "./public-cafe";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/c/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = await publicCafePage(slug);
  if (!page) return { title: "Café not found" };
  return {
    title: `${page.cafe.name} · ${page.cafe.locality}, ${page.cafe.city}`,
    description: page.cafe.tagline ?? `Menu, photos and table reservations at ${page.cafe.name}.`,
    openGraph: { title: page.cafe.name, description: page.cafe.tagline ?? undefined, images: page.cafe.cover ? [page.cafe.cover] : undefined },
  };
}

export default async function CafePage({ params }: PageProps<"/c/[slug]">) {
  const { slug } = await params;
  const page = await publicCafePage(slug);
  if (!page) notFound();
  const cafe = await findPublicCafe(slug);
  const review = cafe ? googleReviewLink(cafe.featureFlags, cafe.settings) : null;
  return (
    <>
      <OfferStrip offers={cafe ? await liveOffers(cafe.id) : []} />
      <PublicCafe data={JSON.parse(JSON.stringify(page))} />
      {review && <p className="pb-10 text-center"><a href={review} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline" })}>Review us on Google</a></p>}
    </>
  );
}
