import { and, eq, gt, lt, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { rateLimits, resetRequests, resetTokens, sessions, teamMembers, teams, users } from "@/db/schema";
import { hashPassword, hashToken, newToken, verifyPassword } from "../crypto";
import { AppError } from "../errors";
import { passwordSchema } from "../validation";
import type { Team } from "./access";

const HOUR = 3600_000;
const SESSION_MS = { admin: 12 * HOUR, member: 14 * 24 * HOUR };
const RESET_MS = 24 * HOUR;

export type SessionUser = {
  id: string; username: string; email: string; name: string; avatarUrl: string | null; gender: "male" | "female" | null; role: "admin" | "member"; mustChangePassword: boolean;
  teams: Team[];
};

/** Fixed-window counter kept in Postgres so limits hold across every server instance. */
export async function hitRateLimit(key: string, max: number, windowMs: number) {
  const db = await getDb();
  const resetAt = new Date(Date.now() + windowMs);
  const [row] = await db.insert(rateLimits).values({ key, count: 1, resetAt }).onConflictDoUpdate({
    target: rateLimits.key,
    set: {
      count: sql`case when ${rateLimits.resetAt} < now() then 1 else ${rateLimits.count} + 1 end`,
      resetAt: sql`case when ${rateLimits.resetAt} < now() then excluded.reset_at else ${rateLimits.resetAt} end`,
    },
  }).returning();
  if (row.count > max) {
    const mins = Math.max(1, Math.ceil((row.resetAt.getTime() - Date.now()) / 60_000));
    throw new AppError(`Too many attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`);
  }
}

let dummyHash: Promise<string> | undefined;

export async function authenticate(identifier: string, password: string, ip: string) {
  const login = identifier.trim().toLowerCase().slice(0, 200);
  const WINDOW = 15 * 60_000;
  const db = await getDb();
  const [[user]] = await Promise.all([
    db.select().from(users).where(or(eq(users.username, login), eq(users.email, login))).limit(1),
    hitRateLimit(`login:ip:${ip}`, 50, WINDOW),
    hitRateLimit(`login:user:${login}:${ip}`, 8, WINDOW),
    hitRateLimit(`login:user:${login}`, 40, WINDOW),
  ]);
  // Always do the hashing work, so response time does not reveal whether the account exists.
  dummyHash ??= hashPassword("not-a-real-password");
  const ok = await verifyPassword(password.slice(0, 200), user?.passwordHash ?? (await dummyHash));
  if (!user || !ok || !user.active) throw new AppError("Wrong username or password.");
  await db.delete(rateLimits).where(eq(rateLimits.key, `login:user:${login}:${ip}`));
  return user;
}

export async function createSession(user: { id: string; role: "admin" | "member" }) {
  const db = await getDb();
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_MS[user.role]);
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId: user.id, expiresAt });
  return { token, expiresAt };
}

/** Housekeeping; nothing depends on it, because expiry is also checked on every read. */
export async function deleteExpired() {
  const db = await getDb();
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.delete(rateLimits).where(lt(rateLimits.resetAt, new Date()));
}

/** The signed-in user and the teams they can open, in one query because every page needs both. Same rule as teamsFor. */
export async function findSessionUser(token: string): Promise<SessionUser | null> {
  const db = await getDb();
  const [row] = await db.select({
    id: users.id, username: users.username, email: users.email, name: users.name, avatarUrl: users.avatarUrl, gender: users.gender, role: users.role,
    mustChangePassword: users.mustChangePassword,
    teams: sql<Team[]>`(
      select coalesce(json_agg(json_build_object('id', t.id, 'key', t.key, 'name', t.name, 'color', t.color) order by t.name), '[]'::json)
      from ${teams} t
      where not t.archived and (${users.role} = 'admin'
        or exists (select 1 from ${teamMembers} m where m.team_id = t.id and m.user_id = ${users.id}))
    )`,
  }).from(sessions).innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date()), eq(users.active, true)));
  return row ?? null;
}

export async function destroySession(token: string) {
  await (await getDb()).delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

export async function changePassword(userId: string, current: string, next: string, keepToken?: string) {
  const db = await getDb();
  await hitRateLimit(`password:${userId}`, 10, 15 * 60_000);
  const password = passwordSchema.parse(next);
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user || !(await verifyPassword(current.slice(0, 200), user.passwordHash))) throw new AppError("Your current password is not correct.");
  if (current === password) throw new AppError("Choose a password you are not already using.");
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ passwordHash, mustChangePassword: false }).where(eq(users.id, userId));
    await tx.delete(resetTokens).where(eq(resetTokens.userId, userId));
    await tx.delete(sessions).where(and(eq(sessions.userId, userId), keepToken ? ne(sessions.tokenHash, hashToken(keepToken)) : undefined));
  });
}

/** Records a "forgot password" request for admins to act on. Never reveals whether the account exists. */
export async function requestReset(identifier: string, ip: string) {
  await hitRateLimit(`forgot:${ip}`, 10, HOUR);
  const login = identifier.trim().toLowerCase().slice(0, 200);
  const db = await getDb();
  const [user] = await db.select({ id: users.id }).from(users)
    .where(and(or(eq(users.username, login), eq(users.email, login)), eq(users.active, true)));
  if (user) await db.insert(resetRequests).values({ userId: user.id }).onConflictDoNothing();
}

export async function createResetToken(userId: string) {
  const db = await getDb();
  const token = newToken();
  await db.transaction(async (tx) => {
    await tx.delete(resetTokens).where(eq(resetTokens.userId, userId));
    await tx.insert(resetTokens).values({ tokenHash: hashToken(token), userId, expiresAt: new Date(Date.now() + RESET_MS) });
    await tx.delete(resetRequests).where(eq(resetRequests.userId, userId));
  });
  return token;
}

export async function resetPassword(token: string, next: string, ip: string) {
  await hitRateLimit(`reset:${ip}`, 20, HOUR);
  const passwordHash = await hashPassword(passwordSchema.parse(next));
  const db = await getDb();
  return db.transaction(async (tx) => {
    // Deleting the row claims the token, so it works once even if submitted twice at the same moment.
    const [row] = await tx.delete(resetTokens)
      .where(and(eq(resetTokens.tokenHash, hashToken(token)), gt(resetTokens.expiresAt, new Date()))).returning();
    if (!row) throw new AppError("This reset link has expired or was already used. Ask an admin for a new one.");
    const [user] = await tx.update(users).set({ passwordHash, mustChangePassword: false }).where(eq(users.id, row.userId)).returning();
    await tx.delete(sessions).where(eq(sessions.userId, row.userId));
    return user.role;
  });
}
