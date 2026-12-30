import { adminDb } from "@/server/db/client";
import { open } from "@/server/security/secrets";

/**
 * Older cafés were given team logins on approval. Their passwords stay visible on the Staff screen until changed.
 * New cafés get none: the owner creates each login.
 */
interface Starter { userId: string; label: string; email: string; secret: string }
const startersOf = (settings: unknown): Starter[] => {
  const list = (settings as { starterLogins?: unknown } | null)?.starterLogins;
  return Array.isArray(list) ? (list as Starter[]).filter((s) => s && typeof s.userId === "string" && typeof s.secret === "string") : [];
};

/** The default logins whose password nobody has changed yet (the account still exists and is the same address). */
export async function starterLogins(cafeId: string) {
  const cafe = await adminDb.cafe.findUnique({ where: { id: cafeId }, select: { settings: true } });
  const starters = startersOf(cafe?.settings);
  if (!starters.length) return [];
  const users = await adminDb.user.findMany({ where: { cafeId, deletedAt: null, id: { in: starters.map((s) => s.userId) } }, select: { id: true, email: true } });
  const byId = new Map(users.map((u) => [u.id, u.email]));
  return starters.filter((s) => byId.has(s.userId)).map((s) => ({ userId: s.userId, label: s.label, email: byId.get(s.userId)!, password: open(s.secret) ?? "" })).filter((s) => s.password);
}

/** Called when someone's password is changed (or their email, to keep the list right). */
export async function forgetStarter(cafeId: string, userId: string, opts: { email?: string; passwordChanged: boolean }) {
  const cafe = await adminDb.cafe.findUnique({ where: { id: cafeId }, select: { settings: true } });
  const starters = startersOf(cafe?.settings);
  if (!starters.some((s) => s.userId === userId)) return;
  const next = opts.passwordChanged ? starters.filter((s) => s.userId !== userId) : starters.map((s) => (s.userId === userId && opts.email ? { ...s, email: opts.email } : s));
  await adminDb.cafe.update({ where: { id: cafeId }, data: { settings: { ...((cafe!.settings ?? {}) as object), starterLogins: next } as object } });
}
