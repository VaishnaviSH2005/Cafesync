import { moduleOn } from "@/lib/modules";
import { adminDb } from "@/server/db/client";
import { ApiError } from "@/server/http";
import { findPublicCafe } from "./public-cafe";

/** How long a scanned-but-not-yet-ordered token is kept for that guest before someone else may have it. */
const HOLD_MINUTES = 15;

type Claimed = { token: string; label: string | null; number: number };

/**
 * Give a guest a takeaway token. One café QR is printed for everybody; each scan hands out the lowest free
 * token, which then works exactly like a table. `FOR UPDATE SKIP LOCKED` means two guests scanning in the same
 * instant can never be given the same token.
 *
 * A guest who scans again (same phone) is sent back to their own token while it is still theirs.
 */
export async function claimTakeawayToken(slug: string, resumeToken?: string | null): Promise<Claimed> {
  const cafe = await findPublicCafe(slug);
  if (!cafe || !moduleOn(cafe.featureFlags, "takeaway")) throw ApiError.notFound("This café isn't taking orders here");

  if (resumeToken) {
    const mine = await adminDb.table.findFirst({
      where: { token: resumeToken, cafeId: cafe.id, kind: "TAKEAWAY", deletedAt: null, isActive: true },
      select: { id: true, token: true, label: true, number: true, heldUntil: true },
    });
    if (mine) {
      const ordering = await adminDb.tableSession.count({ where: { tableId: mine.id, status: { in: ["OPEN", "BILLING"] } } });
      if (ordering || (mine.heldUntil && mine.heldUntil > new Date())) {
        if (!ordering) await adminDb.table.update({ where: { id: mine.id }, data: { heldUntil: new Date(Date.now() + HOLD_MINUTES * 60_000) } });
        return mine;
      }
    }
  }

  // heldUntil is stored as a plain UTC timestamp, so compare it with UTC "now".
  const rows = await adminDb.$queryRaw<Claimed[]>`
    UPDATE "Table" SET "heldUntil" = (now() AT TIME ZONE 'UTC') + make_interval(mins => ${HOLD_MINUTES})
    WHERE "id" = (
      SELECT t."id" FROM "Table" t
      WHERE t."cafeId" = ${cafe.id}::uuid AND t."kind" = 'TAKEAWAY'::"TableKind" AND t."deletedAt" IS NULL AND t."isActive" AND t."number" <= 2000
        AND (t."heldUntil" IS NULL OR t."heldUntil" < (now() AT TIME ZONE 'UTC'))
        AND NOT EXISTS (SELECT 1 FROM "TableSession" s WHERE s."tableId" = t."id" AND s."status" IN ('OPEN', 'BILLING'))
      ORDER BY t."number" LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING "token", "label", "number"`;
  if (!rows.length) {
    const any = await adminDb.table.count({ where: { cafeId: cafe.id, kind: "TAKEAWAY", number: { lte: 2000 }, deletedAt: null, isActive: true } });
    throw any ? ApiError.conflict("All takeaway tokens are in use right now. Please try again in a few minutes, or ask at the counter.") : ApiError.notFound("This café isn't taking takeaway orders by QR");
  }
  return rows[0];
}
