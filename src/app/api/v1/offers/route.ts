import { offerInput } from "@/schemas/offer";
import { withAuth } from "@/server/auth/guard";
import { createOffer } from "@/server/owner/offers";

export const POST = withAuth({ permission: "cafe.settings.manage" }, async ({ req }) => Response.json(await createOffer(offerInput.parse(await req.json())), { status: 201 }));
