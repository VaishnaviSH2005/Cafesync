import { z } from "zod";
import { withAuth } from "@/server/auth/guard";
import { MAX_TOKENS, setTakeawaySlots, takeawayState } from "@/server/owner/takeaway";

export const GET = withAuth({ permission: "tables.manage" }, async () => Response.json(await takeawayState()));
export const PUT = withAuth({ permission: "tables.manage" }, async ({ req }) => {
  const { slots } = z.object({ slots: z.number().int().min(0).max(MAX_TOKENS) }).parse(await req.json());
  return Response.json(await setTakeawaySlots(slots));
});
