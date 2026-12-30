import { itemInput } from "@/schemas/menu";
import { withAuth } from "@/server/auth/guard";
import { createItem } from "@/server/owner/menu";

export const POST = withAuth({ permission: "menu.manage" }, async ({ req, principal }) => {
  const body = itemInput.parse(await req.json());
  // GST is the owner's to set.
  if (principal.role !== "OWNER") body.taxBps = 500;
  return Response.json(await createItem(body, principal.userId), { status: 201 });
});
