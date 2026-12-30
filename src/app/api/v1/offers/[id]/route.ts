import { z } from "zod";
import { offerInput } from "@/schemas/offer";
import { withAuth } from "@/server/auth/guard";
import { removeOffer, updateOffer } from "@/server/owner/offers";

export const PUT = withAuth<{ id: string }>({ permission: "cafe.settings.manage" }, async ({ req, params }) => {
  await updateOffer(z.uuid().parse(params.id), offerInput.parse(await req.json()));
  return Response.json({ ok: true });
});
export const DELETE = withAuth<{ id: string }>({ permission: "cafe.settings.manage" }, async ({ params }) => {
  await removeOffer(z.uuid().parse(params.id));
  return Response.json({ ok: true });
});
