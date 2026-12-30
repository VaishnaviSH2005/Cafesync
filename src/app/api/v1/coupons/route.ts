import { couponInput } from "@/schemas/billing";
import { withAuth } from "@/server/auth/guard";
import { listCoupons, saveCoupon } from "@/server/owner/billing";

export const GET = withAuth({ permission: ["billing.discount", "cafe.settings.manage"] }, async () => Response.json({ coupons: await listCoupons() }));
export const POST = withAuth({ permission: "cafe.settings.manage" }, async ({ req, principal }) => {
  // Creating a coupon hands out money, so it stays with the owner.
  if (principal.role === "STAFF") return Response.json({ error: { code: "forbidden", message: "Only the owner can create coupons" } }, { status: 403 });
  return Response.json(await saveCoupon(couponInput.parse(await req.json())), { status: 201 });
});
