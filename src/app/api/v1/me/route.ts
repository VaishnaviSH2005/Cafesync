import { withAuth } from "@/server/auth/guard";
import { ApiError, enforceRateLimit } from "@/server/http";
import { myDetails, updateMyDetails } from "@/server/platform/me";

/** Who am I? Useful for clients, and the canonical example of a guarded route. */
export const GET = withAuth({ allowUnapproved: true }, async ({ principal }) =>
  Response.json({
    id: principal.userId,
    name: principal.name,
    role: principal.role,
    cafeId: principal.cafeId,
    cafeStatus: principal.cafeStatus,
    permissions: [...principal.permissions],
    impersonating: !!principal.impersonation,
  }),
);

export const PATCH = withAuth({}, async ({ req, principal }) => {
  if (principal.impersonation) throw ApiError.forbidden("You can't edit the owner's login while viewing as them");
  enforceRateLimit(`me:${principal.userId}`, 10, 300);
  await updateMyDetails(principal.userId, myDetails.parse(await req.json()));
  return Response.json({ ok: true });
});
