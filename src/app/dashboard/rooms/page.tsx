import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/auth/page-guard";
import { runWithTenant } from "@/server/db/context";
import { roomsAllowed, roomsWithQr } from "@/server/owner/rooms";
import { RoomsManager } from "./rooms-manager";

export const metadata: Metadata = { title: "Rooms" };
export const dynamic = "force-dynamic";

export default async function RoomsPage() {
  const p = await requirePage({ permission: "tables.manage" });
  const rooms = await runWithTenant({ cafeId: p.cafeId!, actorType: "user", actorId: p.userId }, async () => ((await roomsAllowed()) ? roomsWithQr() : null));
  if (!rooms) notFound(); // the platform has not switched room service on for this café
  return <RoomsManager rooms={rooms} />;
}
