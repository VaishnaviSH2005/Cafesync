import { withAuth } from "@/server/auth/guard";
import { ApiError } from "@/server/http";
import { exportCustomersCsv } from "@/server/owner/customers";

// The whole phonebook in one file is for the owner and managers, not every counter login.
export const GET = withAuth({ permission: "customers.view" }, async ({ principal }) => {
  if (!principal.permissions.has("staff.manage")) throw ApiError.forbidden("Only the owner or a manager can export the guest list");
  return new Response(await exportCustomersCsv(), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="customers.csv"', "Cache-Control": "no-store" } });
});
