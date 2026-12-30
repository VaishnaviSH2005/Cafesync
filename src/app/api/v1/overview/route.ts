import { withAuth } from "@/server/auth/guard";
import { getOverview } from "@/server/owner/overview";

export const GET = withAuth({}, async ({ principal }) => {
  const o = await getOverview();
  // Guest names on bookings are only for people who handle bookings.
  return Response.json(principal.permissions.has("reservations.manage") ? o : { ...o, upcoming: [] });
});
