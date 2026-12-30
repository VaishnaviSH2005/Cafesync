import { newCustomer } from "@/schemas/customer";
import { withAuth } from "@/server/auth/guard";
import { addCustomer } from "@/server/owner/customers";

export const POST = withAuth({ permission: "customers.view" }, async ({ req }) => Response.json(await addCustomer(newCustomer.parse(await req.json())), { status: 201 }));
