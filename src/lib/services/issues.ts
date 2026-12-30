import { randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, inArray, isNull, lte, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { z } from "zod";
import { atomic, getDb, type Db } from "@/db";
import { activity, comments, issueLabels, issues, labels, notifications, projects, teams, users } from "@/db/schema";
import { OPEN_STATUSES, PAGE_SIZE, PRIORITY_LABEL, STATUSES, STATUS_LABEL, type Status } from "../constants";
import { AppError } from "../errors";
import { commentSchema, issuePatchSchema, newIssueSchema, uuid } from "../validation";
import { assertTeam, assignableUsers, teamsFor, type Actor } from "./access";

const assignee = alias(users, "assignee");

const rowFields = {
  id: issues.id, teamId: issues.teamId, teamKey: teams.key, number: issues.number, title: issues.title,
  status: issues.status, priority: issues.priority, dueDate: issues.dueDate, sortOrder: issues.sortOrder,
  projectId: issues.projectId, projectName: projects.name, assigneeId: issues.assigneeId, assigneeName: assignee.name,
  updatedAt: issues.updatedAt,
  labels: sql<Label[]>`(
    select coalesce(json_agg(json_build_object('id', l.id, 'name', l.name, 'color', l.color) order by l.name), '[]'::json)
    from ${issueLabels} il join ${labels} l on l.id = il.label_id where il.issue_id = ${issues.id}
  )`,
};

export type Label = typeof labels.$inferSelect;
export type IssueRow = {
  id: string; teamId: string; teamKey: string; number: number; title: string; status: Status; priority: number;
  dueDate: string | null; sortOrder: number; projectId: string | null; projectName: string | null;
  assigneeId: string | null; assigneeName: string | null; updatedAt: Date; labels: Label[];
};

async function selectIssues(where: SQL | undefined, order: SQL[], limit: number): Promise<IssueRow[]> {
  const db = await getDb();
  return db.select(rowFields).from(issues)
    .innerJoin(teams, eq(teams.id, issues.teamId))
    .leftJoin(projects, eq(projects.id, issues.projectId))
    .leftJoin(assignee, eq(assignee.id, issues.assigneeId))
    .where(where).orderBy(...order).limit(limit);
}

/** Prefix match on every word, served by the GIN index on the title. */
function titleMatches(q: string): SQL | undefined {
  const words = q.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.slice(0, 8);
  if (!words) return undefined;
  return sql`to_tsvector('simple', ${issues.title}) @@ to_tsquery('simple', ${words.map((w) => `${w}:*`).join(" & ")})`;
}

export type Filters = { assignee?: string; priority?: string; label?: string; project?: string; q?: string };
export type Column = { status: Status; total: number; issues: IssueRow[] };

const isUuid = (v?: string) => uuid.safeParse(v).success;

export async function listByStatus(user: Actor, teamId: string, f: Filters, perStatus = PAGE_SIZE): Promise<Column[]> {
  await assertTeam(user, { id: teamId });
  const db = await getDb();
  const where = and(
    eq(issues.teamId, teamId),
    f.assignee === "none" ? isNull(issues.assigneeId)
      : f.assignee === "me" ? eq(issues.assigneeId, user.id)
      : isUuid(f.assignee) ? eq(issues.assigneeId, f.assignee!) : undefined,
    f.priority && /^[0-4]$/.test(f.priority) ? eq(issues.priority, Number(f.priority)) : undefined,
    isUuid(f.project) ? eq(issues.projectId, f.project!) : undefined,
    isUuid(f.label)
      ? inArray(issues.id, db.select({ id: issueLabels.issueId }).from(issueLabels).where(eq(issueLabels.labelId, f.label!)))
      : undefined,
    f.q ? titleMatches(f.q) : undefined,
  );
  // One query fetches the top of every column plus its total, instead of a query per column.
  const ranked = db.select({
    id: issues.id,
    total: sql<number>`(count(*) over (partition by ${issues.status}))::int`.as("total"),
    rank: sql<number>`row_number() over (partition by ${issues.status} order by ${issues.sortOrder}, ${issues.number} desc)`.as("rank"),
  }).from(issues).where(where).as("ranked");
  const rows = await db.select({ ...rowFields, total: ranked.total }).from(ranked)
    .innerJoin(issues, eq(issues.id, ranked.id))
    .innerJoin(teams, eq(teams.id, issues.teamId))
    .leftJoin(projects, eq(projects.id, issues.projectId))
    .leftJoin(assignee, eq(assignee.id, issues.assigneeId))
    .where(lte(ranked.rank, perStatus)).orderBy(asc(ranked.rank));
  const byStatus = Map.groupBy(rows, (r) => r.status);
  return STATUSES.map((status) => {
    const found = byStatus.get(status) ?? [];
    return { status, total: found[0]?.total ?? 0, issues: found.map(({ total: _, ...issue }) => issue) };
  });
}

export async function myOpenIssues(user: Actor) {
  const ids = (await teamsFor(user)).map((t) => t.id);
  if (!ids.length) return [];
  // Urgent (1) to Low (4) first, "No priority" (0) last.
  return selectIssues(
    and(eq(issues.assigneeId, user.id), inArray(issues.status, OPEN_STATUSES), inArray(issues.teamId, ids)),
    [sql`case when ${issues.priority} = 0 then 5 else ${issues.priority} end`, sql`${issues.dueDate} asc nulls last`, desc(issues.updatedAt)],
    200,
  );
}

export async function searchIssues(user: Actor, q: string) {
  const ids = (await teamsFor(user)).map((t) => t.id);
  if (!ids.length) return [];
  const ref = q.trim().match(/^([a-z][a-z0-9]{1,5})-(\d{1,9})$/i);
  const match = ref ? and(eq(teams.key, ref[1].toUpperCase()), eq(issues.number, Number(ref[2]))) : titleMatches(q);
  return match ? selectIssues(and(inArray(issues.teamId, ids), match), [desc(issues.updatedAt)], 12) : [];
}

export async function getIssue(user: Actor, identifier: string) {
  const m = identifier.match(/^([a-z][a-z0-9]{1,5})-(\d{1,9})$/i);
  if (!m) throw new AppError("That issue does not exist.");
  const team = await assertTeam(user, { key: m[1] });
  const db = await getDb();
  const where = and(eq(issues.teamId, team.id), eq(issues.number, Number(m[2])));
  const thisIssue = db.select({ id: issues.id }).from(issues).where(where);
  // All at once: the related queries find the issue themselves rather than waiting for its id.
  const [[row], [extra], thread, log, waiting] = await Promise.all([
    selectIssues(where, [asc(issues.id)], 1),
    db.select({ description: issues.description, createdAt: issues.createdAt, creatorId: issues.creatorId, creatorName: users.name })
      .from(issues).leftJoin(users, eq(users.id, issues.creatorId)).where(where),
    db.select({ id: comments.id, body: comments.body, createdAt: comments.createdAt, authorId: comments.authorId, authorName: users.name, authorAvatarUrl: users.avatarUrl, authorRole: users.role })
      .from(comments).leftJoin(users, eq(users.id, comments.authorId)).where(inArray(comments.issueId, thisIssue))
      .orderBy(desc(comments.createdAt)).limit(200),
    db.select({ id: activity.id, text: activity.text, createdAt: activity.createdAt, actorName: users.name, actorAvatarUrl: users.avatarUrl, actorRole: users.role })
      .from(activity).leftJoin(users, eq(users.id, activity.actorId)).where(inArray(activity.issueId, thisIssue))
      .orderBy(desc(activity.createdAt)).limit(100),
    db.select({ id: notifications.id }).from(notifications)
      .where(and(eq(notifications.userId, user.id), inArray(notifications.issueId, thisIssue), isNull(notifications.readAt))).limit(1),
  ]);
  if (!row) throw new AppError("That issue does not exist.");
  return { team, issue: { ...row, ...extra }, comments: thread.reverse(), activity: log.reverse(), unread: waiting.length > 0 };
}

/** Everything the create dialog and pickers need for one team. */
export async function teamMeta(user: Actor, teamId: string) {
  await assertTeam(user, { id: teamId });
  return loadTeamMeta(teamId);
}

/** Does no access check of its own; callers must have checked the team first. */
export async function loadTeamMeta(teamId: string) {
  const db = await getDb();
  const [people, projectRows, labelRows] = await Promise.all([
    assignableUsers(teamId),
    db.select({ id: projects.id, name: projects.name }).from(projects).where(eq(projects.teamId, teamId)).orderBy(asc(projects.name)),
    db.select().from(labels).orderBy(asc(labels.name)),
  ]);
  return { people, projects: projectRows, labels: labelRows };
}
export type TeamMeta = Awaited<ReturnType<typeof teamMeta>>;

function notify(q: Db, actor: Actor, issueId: string, userIds: (string | null)[], text: string) {
  const to = [...new Set(userIds)].filter((id): id is string => !!id && id !== actor.id);
  return to.length ? [q.insert(notifications).values(to.map((userId) => ({ userId, issueId, actorId: actor.id, text })))] : [];
}

/** Confirms that referenced people, projects and labels really belong to the issue's team. */
async function resolveRefs(user: Actor, teamId: string, refs: { assigneeId?: string | null; projectId?: string | null; labelIds?: string[] }) {
  if (!refs.assigneeId && !refs.projectId && !refs.labelIds?.length) return {};
  // Read fresh rather than from the cache, so nobody can be assigned just after leaving the team.
  const meta = await teamMeta(user, teamId);
  const person = refs.assigneeId ? meta.people.find((p) => p.id === refs.assigneeId) : undefined;
  if (refs.assigneeId && !person) throw new AppError("That person is not in this team.");
  const project = refs.projectId ? meta.projects.find((p) => p.id === refs.projectId) : undefined;
  if (refs.projectId && !project) throw new AppError("That project is not in this team.");
  const known = new Set(meta.labels.map((l) => l.id));
  if (refs.labelIds?.some((id) => !known.has(id))) throw new AppError("One of those labels no longer exists.");
  return { person, project };
}

export async function createIssue(user: Actor, raw: z.input<typeof newIssueSchema>) {
  const { labelIds: rawLabels, ...input } = newIssueSchema.parse(raw);
  const labelIds = [...new Set(rawLabels)];
  const team = await assertTeam(user, { id: input.teamId });
  await resolveRefs(user, team.id, { ...input, labelIds });
  const id = randomUUID();
  const results = await atomic((q) => [
    // The row lock taken by this update hands out numbers without gaps or duplicates.
    q.update(teams).set({ nextNumber: sql`${teams.nextNumber} + 1` }).where(eq(teams.id, team.id)).returning({ next: teams.nextNumber }),
    // Negative time puts new issues at the top of their column.
    q.insert(issues).values({
      ...input, id, creatorId: user.id, sortOrder: -Date.now(),
      number: sql`(select t.next_number - 1 from ${teams} t where t.id = ${team.id})`,
    }),
    ...(labelIds.length ? [q.insert(issueLabels).values(labelIds.map((labelId) => ({ issueId: id, labelId })))] : []),
    q.insert(activity).values({ issueId: id, actorId: user.id, text: "created the issue" }),
    ...notify(q, user, id, [input.assigneeId], "assigned you"),
  ]);
  const [{ next }] = results[0] as { next: number }[];
  return { identifier: `${team.key}-${next - 1}` };
}

/** Loads an issue by id and checks that the user can reach its team. */
async function loadIssue(user: Actor, id: string) {
  const db = await getDb();
  const [issue] = await db.select().from(issues).where(eq(issues.id, uuid.parse(id)));
  if (!issue) throw new AppError("That issue does not exist.");
  const team = await assertTeam(user, { id: issue.teamId });
  return { issue, team };
}

export async function updateIssue(user: Actor, id: string, raw: z.input<typeof issuePatchSchema>) {
  const { labelIds: rawLabels, ...patch } = issuePatchSchema.parse(raw);
  const labelIds = rawLabels && [...new Set(rawLabels)];
  const { issue } = await loadIssue(user, id);
  const { person, project } = await resolveRefs(user, issue.teamId, { ...patch, labelIds });
  const changed = (k: keyof typeof patch) => patch[k] !== undefined && patch[k] !== issue[k];

  const log: string[] = [];
  if (changed("title")) log.push(`renamed it to “${patch.title}”`);
  if (changed("description")) log.push("edited the description");
  if (changed("status")) log.push(`moved it from ${STATUS_LABEL[issue.status]} to ${STATUS_LABEL[patch.status!]}`);
  if (changed("priority")) log.push(`set priority to ${PRIORITY_LABEL[patch.priority!]}`);
  if (changed("assigneeId")) log.push(person ? `assigned it to ${person.name}` : "removed the assignee");
  if (changed("projectId")) log.push(project ? `added it to ${project.name}` : "removed it from its project");
  if (changed("dueDate")) log.push(patch.dueDate ? `set the due date to ${patch.dueDate}` : "removed the due date");
  if (labelIds) log.push("changed the labels");

  await atomic((q) => [
    // Reordering alone is not an edit, so it leaves the "updated" time as it was.
    q.update(issues).set({ ...patch, updatedAt: log.length ? new Date() : issue.updatedAt }).where(eq(issues.id, issue.id)),
    ...(labelIds ? [q.delete(issueLabels).where(eq(issueLabels.issueId, issue.id))] : []),
    ...(labelIds?.length ? [q.insert(issueLabels).values(labelIds.map((labelId) => ({ issueId: issue.id, labelId })))] : []),
    ...(log.length ? [q.insert(activity).values(log.map((text) => ({ issueId: issue.id, actorId: user.id, text })))] : []),
    ...(changed("assigneeId") ? notify(q, user, issue.id, [patch.assigneeId!], "assigned you") : []),
    ...(changed("status") ? notify(q, user, issue.id, [issue.assigneeId, issue.creatorId], `moved this to ${STATUS_LABEL[patch.status!]}`) : []),
  ]);
}

export async function deleteIssue(user: Actor, id: string) {
  const { issue, team } = await loadIssue(user, id);
  if (user.role !== "admin" && issue.creatorId !== user.id) throw new AppError("Only the person who created this issue or an admin can delete it.");
  await (await getDb()).delete(issues).where(eq(issues.id, issue.id));
  return { teamKey: team.key };
}

export async function addComment(user: Actor, issueId: string, raw: string) {
  const body = commentSchema.parse(raw);
  const { issue } = await loadIssue(user, issueId);
  const handles = new Set([...body.matchAll(/(?<![\w@])@([a-z0-9][a-z0-9._-]*)/gi)].map((m) => m[1].toLowerCase().replace(/[._-]+$/, "")));
  const mentioned = handles.size ? (await assignableUsers(issue.teamId)).filter((p) => handles.has(p.username)).map((p) => p.id) : [];
  await atomic((q) => [
    q.insert(comments).values({ issueId, authorId: user.id, body }),
    ...notify(q, user, issueId, mentioned, "mentioned you"),
    ...notify(q, user, issueId, [issue.assigneeId, issue.creatorId].filter((id) => !id || !mentioned.includes(id)), "commented"),
  ]);
}

export async function deleteComment(user: Actor, commentId: string) {
  const db = await getDb();
  const [comment] = await db.select().from(comments).where(eq(comments.id, uuid.parse(commentId)));
  if (!comment) throw new AppError("That comment was already deleted.");
  await loadIssue(user, comment.issueId);
  if (user.role !== "admin" && comment.authorId !== user.id) throw new AppError("You can only delete your own comments.");
  await db.delete(comments).where(eq(comments.id, comment.id));
}

export async function inbox(user: Actor) {
  const ids = (await teamsFor(user)).map((t) => t.id);
  if (!ids.length) return [];
  const db = await getDb();
  return db.select({
    id: notifications.id, text: notifications.text, readAt: notifications.readAt, createdAt: notifications.createdAt,
    actorName: users.name, actorAvatarUrl: users.avatarUrl, title: issues.title, number: issues.number, teamKey: teams.key, status: issues.status,
  }).from(notifications)
    .innerJoin(issues, eq(issues.id, notifications.issueId))
    .innerJoin(teams, eq(teams.id, issues.teamId))
    .leftJoin(users, eq(users.id, notifications.actorId))
    .where(and(eq(notifications.userId, user.id), inArray(issues.teamId, ids)))
    .orderBy(desc(notifications.createdAt)).limit(100);
}

export async function unreadCount(user: Actor, teamIds: string[]) {
  if (!teamIds.length) return 0;
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(notifications).innerJoin(issues, eq(issues.id, notifications.issueId))
    .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt), inArray(issues.teamId, teamIds)));
  return n;
}

/** Marks everything read, or only the notifications for one issue. */
export async function markRead(user: Actor, issueId?: string) {
  const db = await getDb();
  await db.update(notifications).set({ readAt: new Date() }).where(and(
    eq(notifications.userId, user.id), isNull(notifications.readAt),
    issueId ? eq(notifications.issueId, uuid.parse(issueId)) : undefined,
  ));
}
