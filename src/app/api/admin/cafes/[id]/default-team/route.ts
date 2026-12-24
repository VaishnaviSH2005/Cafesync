import { z } from "zod";
import { withAuth } from "@/server/auth/guard";
import { adminDb } from "@/server/db/client";
import { ensureDefaultTeam, starterLogins } from "@/server/platform/default-team";

/** What the café's default logins are right now (those whose password was not changed yet). */
export const GET = withAuth<{ id: string }>({ platform: true }, async ({ params }) =>
  Response.json({ logins: await starterLogins(z.uuid().parse(params.id)) }));

/** Create the Kitchen and Cashier logins if the café doesn't have them (older cafés, or ones removed by mistake). */
export const POST = withAuth<{ id: string }>({ platform: true }, async ({ params }) => {
  const id = z.uuid().parse(params.id);
  const created = await adminDb.$transaction((tx) => ensureDefaultTeam(tx, id));
  return Response.json({ created, logins: await starterLogins(id) });
});
