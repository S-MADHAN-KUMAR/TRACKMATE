import { and, asc, count, desc, eq, inArray, ne, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "@/db";
import { auditLog, issues, labels, resetRequests, sessions, teamMembers, teams, users } from "@/db/schema";
import { OPEN_STATUSES } from "../constants";
import { hashPassword, newTempPassword } from "../crypto";
import { AppError } from "../errors";
import { avatarsForGender, DEFAULT_AVATARS, randomDefaultAvatar } from "../theme";
import { editUserSchema, labelSchema, newUserSchema, passwordSchema, profileSchema, teamSchema, uuid } from "../validation";
import type { Actor } from "./access";
import { createResetToken } from "./auth";

function assertAdmin(user: Actor) {
  if (user.role !== "admin") throw new AppError("Only admins can do that.");
}

async function audit(actor: Actor, action: string, detail: Record<string, unknown>) {
  await (await getDb()).insert(auditLog).values({ actorId: actor.id, action, detail });
}

async function assertFree(fields: { username?: string; email: string }, exceptId?: string) {
  const db = await getDb();
  const clash = await db.select({ username: users.username }).from(users).where(and(
    or(eq(users.email, fields.email), fields.username ? eq(users.username, fields.username) : undefined),
    exceptId ? ne(users.id, exceptId) : undefined,
  )).limit(1);
  if (clash.length) throw new AppError(fields.username && clash[0].username === fields.username ? "That username is taken." : "That email is already in use.");
}

async function setTeams(userId: string, teamIds: string[]) {
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.delete(teamMembers).where(eq(teamMembers.userId, userId));
    if (teamIds.length) await tx.insert(teamMembers).values([...new Set(teamIds)].map((teamId) => ({ teamId, userId })));
  });
}

export async function listUsers(actor: Actor) {
  assertAdmin(actor);
  const db = await getDb();
  const [people, memberships, requests] = await Promise.all([
    db.select({
      id: users.id, username: users.username, email: users.email, name: users.name, avatarUrl: users.avatarUrl, gender: users.gender, role: users.role, active: users.active,
      mustChangePassword: users.mustChangePassword, createdAt: users.createdAt,
    }).from(users).orderBy(desc(users.active), asc(users.name)),
    db.select().from(teamMembers),
    db.select().from(resetRequests),
  ]);
  const byUser = Map.groupBy(memberships, (m) => m.userId);
  const asked = new Set(requests.map((r) => r.userId));
  return people.map((p) => ({ ...p, teamIds: (byUser.get(p.id) ?? []).map((m) => m.teamId), resetRequested: asked.has(p.id) }));
}
export type AdminUser = Awaited<ReturnType<typeof listUsers>>[number];

export async function createUser(actor: Actor, raw: z.input<typeof newUserSchema>, rawPassword?: string) {
  assertAdmin(actor);
  const { teamIds, ...input } = newUserSchema.parse(raw);
  const password = rawPassword ? passwordSchema.parse(rawPassword) : newTempPassword();
  await assertFree(input);
  const db = await getDb();
  const [user] = await db.insert(users)
    .values({
      ...input,
      gender: input.gender ?? null,
      avatarUrl: randomDefaultAvatar(input.gender),
      passwordHash: await hashPassword(password),
      mustChangePassword: true,
    }).returning({ id: users.id });
  await setTeams(user.id, teamIds);
  await audit(actor, "Added user", { user: input.username, role: input.role });
  return { username: input.username, password };
}

export async function updateUser(actor: Actor, id: string, raw: z.input<typeof editUserSchema>) {
  assertAdmin(actor);
  const { teamIds, ...input } = editUserSchema.parse(raw);
  // Admins cannot demote or deactivate themselves, which also guarantees one admin always remains.
  if (id === actor.id && (input.role !== "admin" || !input.active)) throw new AppError("You cannot remove your own admin access.");
  await assertFree(input, uuid.parse(id));
  const db = await getDb();
  const [before] = await db.select().from(users).where(eq(users.id, id));
  if (!before) throw new AppError("That user does not exist.");
  const patch: Partial<typeof users.$inferInsert> = { ...input };
  if (input.gender) {
    const pool = avatarsForGender(input.gender);
    const isPreset = !before.avatarUrl || (DEFAULT_AVATARS as readonly string[]).includes(before.avatarUrl);
    if (isPreset && (!before.avatarUrl || !pool.includes(before.avatarUrl))) {
      patch.avatarUrl = randomDefaultAvatar(input.gender);
    }
  }
  await db.update(users).set(patch).where(eq(users.id, id));
  await setTeams(id, teamIds);
  if (!input.active || input.role !== before.role) await db.delete(sessions).where(eq(sessions.userId, id));
  await audit(actor, "Updated user", { user: before.username, role: input.role, active: input.active });
}

export async function issueResetLink(actor: Actor, userId: string) {
  assertAdmin(actor);
  const db = await getDb();
  const [user] = await db.select().from(users).where(eq(users.id, uuid.parse(userId)));
  if (!user?.active) throw new AppError("That user does not exist or is deactivated.");
  const token = await createResetToken(user.id);
  await audit(actor, "Created password reset link", { user: user.username });
  return { username: user.username, token };
}

export async function dismissReset(actor: Actor, userId: string) {
  assertAdmin(actor);
  await (await getDb()).delete(resetRequests).where(eq(resetRequests.userId, uuid.parse(userId)));
}

export async function listTeams(actor: Actor) {
  assertAdmin(actor);
  const db = await getDb();
  const [rows, members, open] = await Promise.all([
    db.select().from(teams).orderBy(asc(teams.archived), asc(teams.name)),
    db.select().from(teamMembers),
    db.select({ teamId: issues.teamId, n: count() }).from(issues).where(inArray(issues.status, OPEN_STATUSES)).groupBy(issues.teamId),
  ]);
  const byTeam = Map.groupBy(members, (m) => m.teamId);
  const openOf = new Map(open.map((o) => [o.teamId, o.n]));
  return rows.map((t) => ({ ...t, memberIds: (byTeam.get(t.id) ?? []).map((m) => m.userId), open: openOf.get(t.id) ?? 0 }));
}
export type AdminTeam = Awaited<ReturnType<typeof listTeams>>[number];

export async function saveTeam(actor: Actor, id: string | null, raw: z.input<typeof teamSchema>) {
  assertAdmin(actor);
  const { memberIds, ...input } = teamSchema.parse(raw);
  const db = await getDb();
  const clash = await db.select({ id: teams.id }).from(teams).where(and(eq(teams.key, input.key), id ? ne(teams.id, uuid.parse(id)) : undefined));
  if (clash.length) throw new AppError(`The key ${input.key} is already used by another team.`);
  await db.transaction(async (tx) => {
    const [team] = id ? await tx.update(teams).set(input).where(eq(teams.id, id)).returning() : await tx.insert(teams).values(input).returning();
    if (!team) throw new AppError("That team does not exist.");
    await tx.delete(teamMembers).where(eq(teamMembers.teamId, team.id));
    if (memberIds.length) await tx.insert(teamMembers).values([...new Set(memberIds)].map((userId) => ({ teamId: team.id, userId })));
  });
  await audit(actor, id ? "Updated team" : "Created team", { team: input.key, members: memberIds.length });
}

export async function setTeamArchived(actor: Actor, id: string, archived: boolean) {
  assertAdmin(actor);
  const [team] = await (await getDb()).update(teams).set({ archived }).where(eq(teams.id, uuid.parse(id))).returning();
  if (!team) throw new AppError("That team does not exist.");
  await audit(actor, archived ? "Archived team" : "Restored team", { team: team.key });
}

export async function listLabels(actor: Actor) {
  assertAdmin(actor);
  return (await getDb()).select().from(labels).orderBy(asc(labels.name));
}

export async function saveLabel(actor: Actor, id: string | null, raw: z.input<typeof labelSchema>) {
  assertAdmin(actor);
  const input = labelSchema.parse(raw);
  const db = await getDb();
  const clash = await db.select({ id: labels.id }).from(labels)
    .where(and(sql`lower(${labels.name}) = ${input.name.toLowerCase()}`, id ? ne(labels.id, uuid.parse(id)) : undefined));
  if (clash.length) throw new AppError("A label with that name already exists.");
  if (id) await db.update(labels).set(input).where(eq(labels.id, id));
  else await db.insert(labels).values(input);
  await audit(actor, id ? "Updated label" : "Created label", { label: input.name });
}

export async function deleteLabel(actor: Actor, id: string) {
  assertAdmin(actor);
  const [label] = await (await getDb()).delete(labels).where(eq(labels.id, uuid.parse(id))).returning();
  if (label) await audit(actor, "Deleted label", { label: label.name });
}

export async function overview(actor: Actor) {
  assertAdmin(actor);
  const db = await getDb();
  const open = inArray(issues.status, OPEN_STATUSES);
  const [[people], [work], teamRows, requests] = await Promise.all([
    db.select({ active: count() }).from(users).where(eq(users.active, true)),
    db.select({
      open: sql<number>`count(*) filter (where ${open})::int`,
      unassigned: sql<number>`count(*) filter (where ${open} and ${issues.assigneeId} is null)::int`,
      overdue: sql<number>`count(*) filter (where ${open} and ${issues.dueDate} < current_date)::int`,
    }).from(issues).innerJoin(teams, eq(teams.id, issues.teamId)).where(eq(teams.archived, false)),
    listTeams(actor),
    db.select({ id: users.id, name: users.name, username: users.username, avatarUrl: users.avatarUrl, createdAt: resetRequests.createdAt })
      .from(resetRequests).innerJoin(users, eq(users.id, resetRequests.userId)).orderBy(asc(resetRequests.createdAt)),
  ]);
  return { people: people.active, ...work, teams: teamRows.filter((t) => !t.archived), requests };
}

export async function listAudit(actor: Actor, limit = 100) {
  assertAdmin(actor);
  return (await getDb()).select({
    id: auditLog.id, action: auditLog.action, detail: auditLog.detail, createdAt: auditLog.createdAt, actorName: users.name,
  }).from(auditLog).leftJoin(users, eq(users.id, auditLog.actorId)).orderBy(desc(auditLog.createdAt)).limit(limit);
}

export async function updateProfile(user: Actor, raw: z.input<typeof profileSchema>) {
  const input = profileSchema.parse(raw);
  await assertFree(input, user.id);
  const patch: { name: string; email: string; avatarUrl?: string | null } = { name: input.name, email: input.email };
  if (input.avatarUrl !== undefined) patch.avatarUrl = input.avatarUrl;
  await (await getDb()).update(users).set(patch).where(eq(users.id, user.id));
}
