import type { Prisma } from "@/generated/prisma/client";
import { hashPassword } from "@/server/auth/password";
import { STAFF_PRESETS } from "@/server/auth/permissions";
import { adminDb } from "@/server/db/client";
import { open, seal } from "@/server/security/secrets";
import { generateTempPassword } from "./cafes";

/**
 * Every café starts with three logins: the owner (made at sign-up), a Kitchen login and a Cashier login. The two extra
 * ones are made when the café is approved, with a random password the owner can see on the Staff screen until they
 * change it. The password is kept encrypted only until then, and removed the moment it is changed.
 */
export const DEFAULT_TEAM = [
  { key: "kitchen", name: "Kitchen", preset: "KITCHEN" },
  { key: "cashier", name: "Cashier", preset: "CASHIER" },
] as const;

interface Starter { userId: string; label: string; email: string; secret: string }
const startersOf = (settings: unknown): Starter[] => {
  const list = (settings as { starterLogins?: unknown } | null)?.starterLogins;
  return Array.isArray(list) ? (list as Starter[]).filter((s) => s && typeof s.userId === "string" && typeof s.secret === "string") : [];
};

/** The login address for a café's default account. Staff sign in with it like with any email. */
export const defaultEmail = (key: string, slug: string) => `${key}@${slug}.cafeos.local`;

/** Create whichever of the Kitchen and Cashier logins the café does not have yet. Safe to run twice. */
export async function ensureDefaultTeam(tx: Prisma.TransactionClient, cafeId: string) {
  const cafe = await tx.cafe.findUniqueOrThrow({ where: { id: cafeId }, select: { slug: true, settings: true } });
  const starters = startersOf(cafe.settings);
  const created: { label: string; email: string; password: string }[] = [];
  for (const member of DEFAULT_TEAM) {
    const email = defaultEmail(member.key, cafe.slug);
    // Already there, or the café already has someone on that job: leave it alone.
    const has = await tx.user.findFirst({ where: { cafeId, deletedAt: null, OR: [{ email }, { role: "STAFF", preset: member.preset }] }, select: { id: true } });
    if (has) continue;
    const password = generateTempPassword();
    const user = await tx.user.create({
      data: { cafeId, name: member.name, email, role: "STAFF", preset: member.preset, permissions: STAFF_PRESETS[member.preset].permissions, passwordHash: await hashPassword(password) },
      select: { id: true },
    });
    starters.push({ userId: user.id, label: member.name, email, secret: seal(password) });
    created.push({ label: member.name, email, password });
  }
  if (created.length) {
    await tx.cafe.update({ where: { id: cafeId }, data: { settings: { ...((cafe.settings ?? {}) as object), starterLogins: starters } as object } });
  }
  return created;
}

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
