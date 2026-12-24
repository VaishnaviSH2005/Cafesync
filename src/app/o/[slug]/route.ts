import { NextResponse, type NextRequest } from "next/server";
import { ApiError, clientIp, enforceRateLimit } from "@/server/http";
import { claimTakeawayToken } from "@/server/platform/takeaway";

export const dynamic = "force-dynamic";

const page = (title: string, body: string, status: number) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>` +
      `<body style="font-family:system-ui,sans-serif;background:#fbf5ea;color:#2a1a17;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center">` +
      `<div style="max-width:380px"><h1 style="font-size:22px">${title}</h1><p style="line-height:1.5">${body}</p></div></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );

/**
 * The café's one counter QR for guests with no table. Scanning it gives the guest a takeaway token and sends them to
 * that token's ordering page. A cookie remembers the token so scanning again returns to the same one.
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/o/[slug]">) {
  const { slug } = await ctx.params;
  try {
    // Each scan can hold a token for a while, so don't let one phone or script hold them all.
    enforceRateLimit(`pub:takeaway:${clientIp(req)}`, 12, 600);
    const cookie = `cafeos_tk_${slug.toLowerCase().replace(/[^a-z0-9-]/g, "")}`;
    const claimed = await claimTakeawayToken(slug, req.cookies.get(cookie)?.value);
    const res = NextResponse.redirect(new URL(`/t/${claimed.token}`, req.url), 303);
    res.cookies.set(cookie, claimed.token, { httpOnly: true, sameSite: "lax", secure: req.nextUrl.protocol === "https:", maxAge: 6 * 3600, path: "/" });
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (e) {
    if (e instanceof ApiError) return page(e.status === 409 || e.status === 429 ? "Please wait a moment" : "Takeaway ordering isn't available", e.message, e.status);
    throw e;
  }
}
