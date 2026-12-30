import { moduleOn } from "@/lib/modules";

/** The link guests use to review the café on Google Maps, if the platform has switched it on and set one. */
export function googleReviewLink(flags: unknown, settings: unknown): string | null {
  const url = (settings as { googleReviewUrl?: unknown } | null)?.googleReviewUrl;
  return moduleOn(flags, "googleReview") && typeof url === "string" && url ? url : null;
}
