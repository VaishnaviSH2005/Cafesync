import { z } from "zod";
import { customerDetails } from "@/schemas/customer";
import { withAuth } from "@/server/auth/guard";
import { updateCustomer } from "@/server/owner/customers";

export const PATCH = withAuth<{ id: string }>({ permission: "customers.view" }, async ({ req, params }) => {
  await updateCustomer(z.uuid().parse(params.id), customerDetails.parse(await req.json()));
  return Response.json({ ok: true });
});
