import { withAuth } from "@/server/auth/guard";
import { ApiError } from "@/server/http";
import { syncPastBills } from "@/server/owner/customers";

export const POST = withAuth({ permission: "customers.view" }, async ({ principal }) => {
  if (!principal.permissions.has("staff.manage")) throw ApiError.forbidden("Only the owner or a manager can import past bills");
  return Response.json(await syncPastBills());
});
