import { z } from "zod";
import { withAuth } from "@/server/auth/guard";
import { addRooms, listRooms } from "@/server/owner/rooms";

export const GET = withAuth({ permission: "tables.manage" }, async () => Response.json({ rooms: await listRooms() }));
export const POST = withAuth({ permission: "tables.manage" }, async ({ req }) => {
  const { names } = z.object({ names: z.array(z.string().trim().min(1).max(30)).min(1).max(100) }).parse(await req.json());
  return Response.json(await addRooms(names), { status: 201 });
});
