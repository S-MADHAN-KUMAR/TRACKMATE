import { and, asc, desc, eq, gte, inArray, isNotNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db";
import { activity, issues, teamMembers, teams, users } from "@/db/schema";
import { OPEN_STATUSES } from "../constants";
import { teamsFor, type Actor } from "./access";
import { listProjects } from "./projects";

const assignee = alias(users, "dash_assignee");

export interface DashboardBar {
  dayKey: string;
  letter: string;
  full: string;
  count: number;
  pct: number;
  kind: "plan" | "mid" | "light" | "dark";
}

export interface DashboardMember {
  id: string;
  name: string;
  avatarUrl: string | null;
  task: string;
  issueRef: string | null;
  state: "done" | "prog" | "pend";
}

export interface DashboardNextIssue {
  id: string;
  teamKey: string;
  number: number;
  title: string;
  dueDate: string | null;
  priority: number;
  status: string;
  teamName: string;
}

export async function getDashboardData(user: Actor) {
  const myTeams = await teamsFor(user);
  const teamIds = myTeams.map((t) => t.id);

  if (!teamIds.length) {
    return {
      stats: { total: 0, done: 0, running: 0, pending: 0, overdue: 0, recent: 0 },
      bars: buildEmptyBars(),
      nextIssue: null as DashboardNextIssue | null,
      projects: [] as Awaited<ReturnType<typeof listProjects>>,
      teamMembers: [] as DashboardMember[],
      sprintPct: 0,
    };
  }

  const db = await getDb();
  const weekAgo = new Date(Date.now() - 6 * 86400000);
  weekAgo.setHours(0, 0, 0, 0);

  const [[counts], recentActivity, nextRows, projectRows, memberIssues] = await Promise.all([
    db.select({
      total: sql<number>`count(*) filter (where ${issues.status} <> 'canceled')::int`,
      done: sql<number>`count(*) filter (where ${issues.status} = 'done')::int`,
      running: sql<number>`count(*) filter (where ${issues.status} in ('in_progress', 'in_review'))::int`,
      pending: sql<number>`count(*) filter (where ${issues.status} in ('backlog', 'todo'))::int`,
      overdue: sql<number>`count(*) filter (where ${inArray(issues.status, OPEN_STATUSES)} and ${issues.dueDate} < current_date)::int`,
      recent: sql<number>`count(*) filter (where ${issues.updatedAt} >= ${weekAgo} and ${issues.status} <> 'canceled')::int`,
    }).from(issues).where(inArray(issues.teamId, teamIds)),

    db.select({
      day: sql<string>`to_char(${activity.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
      n: sql<number>`count(*)::int`,
    }).from(activity)
      .innerJoin(issues, eq(issues.id, activity.issueId))
      .where(and(inArray(issues.teamId, teamIds), gte(activity.createdAt, weekAgo)))
      .groupBy(sql`to_char(${activity.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`),

    db.select({
      id: issues.id,
      teamKey: teams.key,
      teamName: teams.name,
      number: issues.number,
      title: issues.title,
      dueDate: issues.dueDate,
      priority: issues.priority,
      status: issues.status,
    }).from(issues)
      .innerJoin(teams, eq(teams.id, issues.teamId))
      .where(and(
        inArray(issues.teamId, teamIds),
        inArray(issues.status, OPEN_STATUSES),
      ))
      .orderBy(
        sql`case when ${issues.assigneeId} = ${user.id} then 0 else 1 end`,
        sql`case when ${issues.dueDate} is not null then 0 else 1 end`,
        asc(issues.dueDate),
        sql`case when ${issues.priority} = 0 then 5 else ${issues.priority} end`,
        desc(issues.updatedAt),
      )
      .limit(1),

    listProjects(user),

    db.select({
      userId: assignee.id,
      userName: assignee.name,
      avatarUrl: assignee.avatarUrl,
      title: issues.title,
      status: issues.status,
      teamKey: teams.key,
      number: issues.number,
    }).from(issues)
      .innerJoin(assignee, eq(assignee.id, issues.assigneeId))
      .innerJoin(teams, eq(teams.id, issues.teamId))
      .where(and(inArray(issues.teamId, teamIds), isNotNull(issues.assigneeId), ne(issues.status, "canceled")))
      .orderBy(desc(issues.updatedAt))
      .limit(40),
  ]);

  // Fallback team members if nobody has assigned issues yet.
  let collab: DashboardMember[] = [];
  const seen = new Set<string>();
  for (const row of memberIssues) {
    if (seen.has(row.userId)) continue;
    seen.add(row.userId);
    const state: DashboardMember["state"] =
      row.status === "done" ? "done"
      : row.status === "in_progress" || row.status === "in_review" ? "prog"
      : "pend";
    collab.push({
      id: row.userId,
      name: row.userName,
      avatarUrl: row.avatarUrl,
      task: row.title,
      issueRef: `${row.teamKey}-${row.number}`,
      state,
    });
    if (collab.length >= 4) break;
  }

  if (collab.length < 4) {
    const teammates = await db.selectDistinct({ id: users.id, name: users.name, avatarUrl: users.avatarUrl })
      .from(teamMembers)
      .innerJoin(users, eq(users.id, teamMembers.userId))
      .where(and(inArray(teamMembers.teamId, teamIds), eq(users.active, true)))
      .orderBy(asc(users.name))
      .limit(6);
    for (const m of teammates) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      collab.push({ id: m.id, name: m.name, avatarUrl: m.avatarUrl, task: "No active issue assigned", issueRef: null, state: "pend" });
      if (collab.length >= 4) break;
    }
  }

  const byDay = new Map(recentActivity.map((r) => [r.day, r.n]));
  const bars = buildBars(byDay);
  const total = counts?.total ?? 0;
  const done = counts?.done ?? 0;

  return {
    stats: {
      total,
      done,
      running: counts?.running ?? 0,
      pending: counts?.pending ?? 0,
      overdue: counts?.overdue ?? 0,
      recent: counts?.recent ?? 0,
    },
    bars,
    nextIssue: nextRows[0] ?? null,
    projects: projectRows,
    teamMembers: collab,
    sprintPct: total ? Math.round((done / total) * 100) : 0,
  };
}

const fmtDow = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" });
const fmtDowLetter = new Intl.DateTimeFormat("en-US", { weekday: "narrow", timeZone: "UTC" });

export async function getShellSummary(teamIds: string[]) {
  if (!teamIds.length) return { open: 0, pct: 0 };
  const db = await getDb();
  const [row] = await db.select({
    total: sql<number>`count(*) filter (where ${issues.status} <> 'canceled')::int`,
    done: sql<number>`count(*) filter (where ${issues.status} = 'done')::int`,
    open: sql<number>`count(*) filter (where ${inArray(issues.status, OPEN_STATUSES)})::int`,
  }).from(issues).where(inArray(issues.teamId, teamIds));
  const total = row?.total ?? 0;
  const done = row?.done ?? 0;
  return { open: row?.open ?? 0, pct: total ? Math.round((done / total) * 100) : 0 };
}

function buildEmptyBars(): DashboardBar[] {
  return buildBars(new Map());
}

function buildBars(byDay: Map<string, number>): DashboardBar[] {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setUTCHours(12, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - (6 - i));
    const key = d.toISOString().slice(0, 10);
    return {
      dayKey: key,
      letter: fmtDowLetter.format(d),
      full: fmtDow.format(d),
      count: byDay.get(key) ?? 0,
    };
  });
  const max = Math.max(1, ...days.map((d) => d.count));
  const peak = Math.max(...days.map((d) => d.count));
  const hasAny = peak > 0;
  return days.map((d, i) => {
    if (!hasAny) {
      return { ...d, pct: [34, 48, 42, 56, 46, 38, 30][i], kind: "plan" as const };
    }
    if (d.count === 0) {
      return { ...d, pct: 26, kind: "plan" as const };
    }
    const pct = Math.max(30, Math.round((d.count / max) * 96));
    const kind = d.count === peak ? "dark" : d.count / max >= 0.55 ? "mid" : "light";
    return { ...d, pct, kind };
  });
}
