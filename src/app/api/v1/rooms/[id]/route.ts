import { z } from "zod";
import { withAuth } from "@/server/auth/guard";
import { ApiError } from "@/server/http";
import { deleteRoom, renameRoom } from "@/server/owner/rooms";

const id = (v: string) => { const r = z.uuid().safeParse(v); if (!r.success) throw ApiError.notFound("Room not found"); return r.data; };
export const PATCH = withAuth<{ id: string }>({ permission: "tables.manage" }, async ({ req, params }) => {
  const { name } = z.object({ name: z.string().trim().min(1).max(30) }).parse(await req.json());
  await renameRoom(id(params.id), name);
  return Response.json({ ok: true });
});
export const DELETE = withAuth<{ id: string }>({ permission: "tables.manage" }, async ({ params }) => {
  await deleteRoom(id(params.id));
  return Response.json({ ok: true });
});
