import { z } from "zod";
import { publicRoute } from "@/server/http";
import { submitReview } from "@/server/reviews";

const input = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(500).nullish().transform((v) => v || null) });

export const POST = publicRoute({ name: "review-link", limit: 5, windowSec: 60 }, async (req, ctx: RouteContext<"/api/public/reviews/[token]">) => {
  const { token } = await ctx.params;
  return Response.json(await submitReview(token, input.parse(await req.json())), { status: 201 });
});
