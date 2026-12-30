import { and, asc, eq, inArray, isNotNull, like, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { activity, issues, teamMembers, teams, users } from "@/db/schema";
import { OPEN_STATUSES } from "../constants";
import { AppError } from "../errors";
import { uuid } from "../validation";

export type Team = { id: string; key: string; name: string; color: string };
/** `teams` is filled in when the session was already loaded together with its teams, which saves a query. */
export type Actor = { id: string; role: "admin" | "member"; teams?: Team[] };

/** The single rule for team access: admins see every active team, members see the teams they belong to. */
export async function teamsFor(user: Actor): Promise<Team[]> {
  if (user.teams) return user.teams;
  const db = await getDb();
  const mine = db.select({ id: teamMembers.teamId }).from(teamMembers).where(eq(teamMembers.userId, user.id));
  return db.select({ id: teams.id, key: teams.key, name: teams.name, color: teams.color }).from(teams)
    .where(and(eq(teams.archived, false), user.role === "admin" ? undefined : inArray(teams.id, mine)))
    .orderBy(asc(teams.name));
}

/** Same message for "missing" and "not yours", so ids and keys cannot be probed. */
export async function assertTeam(user: Actor, by: { id: string } | { key: string }): Promise<Team> {
  const team = (await teamsFor(user)).find((t) => ("id" in by ? t.id === by.id : t.key === by.key.toUpperCase()));
  if (!team) throw new AppError("That team does not exist or you do not have access to it.");
  return team;
}

/** People who can be assigned work in a team: its active members, plus active admins. */
export async function assignableUsers(teamId: string) {
  const db = await getDb();
  uuid.parse(teamId);
  const members = db.select({ id: teamMembers.userId }).from(teamMembers).where(eq(teamMembers.teamId, teamId));
  return db.select({ id: users.id, name: users.name, username: users.username, avatarUrl: users.avatarUrl }).from(users)
    .where(and(eq(users.active, true), or(eq(users.role, "admin"), inArray(users.id, members))))
    .orderBy(asc(users.name));
}

export type YourTeamMember = {
  id: string;
  name: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  role: "admin" | "member";
  createdAt: Date;
  open: number;
  done: number;
};

export type YourTeam = Team & {
  members: YourTeamMember[];
};

/** Teams visible to the signed-in user along with each team's active members and issue counts. */
export async function listYourTeams(user: Actor): Promise<YourTeam[]> {
  const myTeams = await teamsFor(user);
  if (!myTeams.length) return [];
  const teamIds = myTeams.map((t) => t.id);
  const db = await getDb();

  const [memberRows, adminRows, issueCounts] = await Promise.all([
    db
      .select({
        teamId: teamMembers.teamId,
        id: users.id,
        name: users.name,
        username: users.username,
        email: users.email,
        avatarUrl: users.avatarUrl,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(teamMembers)
      .innerJoin(users, eq(users.id, teamMembers.userId))
      .where(and(inArray(teamMembers.teamId, teamIds), eq(users.active, true)))
      .orderBy(asc(users.name)),
    db
      .select({
        id: users.id,
        name: users.name,
        username: users.username,
        email: users.email,
        avatarUrl: users.avatarUrl,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(and(eq(users.role, "admin"), eq(users.active, true)))
      .orderBy(asc(users.name)),
    db
      .select({
        teamId: issues.teamId,
        assigneeId: issues.assigneeId,
        open: sql<number>`count(*) filter (where ${inArray(issues.status, OPEN_STATUSES)})::int`,
        done: sql<number>`count(*) filter (where ${issues.status} = 'done')::int`,
      })
      .from(issues)
      .where(and(inArray(issues.teamId, teamIds), isNotNull(issues.assigneeId)))
      .groupBy(issues.teamId, issues.assigneeId),
  ]);

  const countsMap = new Map<string, { open: number; done: number }>();
  for (const row of issueCounts) {
    if (row.assigneeId) {
      countsMap.set(`${row.teamId}:${row.assigneeId}`, { open: row.open, done: row.done });
    }
  }

  const membersByTeam = Map.groupBy(memberRows, (m) => m.teamId);
  return myTeams.map((team) => {
    const seen = new Set<string>();
    const combined = [...adminRows, ...(membersByTeam.get(team.id) ?? [])].filter((m) => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });
    return {
      ...team,
      members: combined.map((m) => {
        const counts = countsMap.get(`${team.id}:${m.id}`);
        return {
          id: m.id,
          name: m.name,
          username: m.username,
          email: m.email,
          avatarUrl: m.avatarUrl,
          role: m.role,
          createdAt: m.createdAt,
          open: counts?.open ?? 0,
          done: counts?.done ?? 0,
        };
      }),
    };
  });
}

export type RankEntry = {
  rank: number;
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  role: "admin" | "member";
  completed: number;
  open: number;
  onTime: number;
  avgCompletionMs: number | null;
  speedBonus: number;
  score: number;
};

export type TeamRankBoard = Team & {
  entries: RankEntry[];
};

const HOUR_MS = 3_600_000;

/** Points awarded for closing one ticket faster (0–50 pts). */
function speedBonusFor(durationMs: number): number {
  const hours = durationMs / HOUR_MS;
  if (hours <= 4) return 50;
  if (hours <= 24) return 35;
  if (hours <= 72) return 20;
  if (hours <= 168) return 10;
  return 0;
}

/** Per-team leaderboard ranked by completed issues and completion speed. Strictly scoped via teamsFor. */
export async function getRankBoard(user: Actor): Promise<TeamRankBoard[]> {
  const myTeams = await teamsFor(user);
  if (!myTeams.length) return [];
  const teamIds = myTeams.map((t) => t.id);
  const db = await getDb();

  const [memberRows, issueRows, doneActivityRows] = await Promise.all([
    db
      .select({
        teamId: teamMembers.teamId,
        id: users.id,
        name: users.name,
        username: users.username,
        avatarUrl: users.avatarUrl,
        role: users.role,
      })
      .from(teamMembers)
      .innerJoin(users, eq(users.id, teamMembers.userId))
      .where(and(inArray(teamMembers.teamId, teamIds), eq(users.active, true)))
      .orderBy(asc(users.name)),
    db
      .select({
        id: issues.id,
        teamId: issues.teamId,
        assigneeId: issues.assigneeId,
        status: issues.status,
        dueDate: issues.dueDate,
        createdAt: issues.createdAt,
        updatedAt: issues.updatedAt,
      })
      .from(issues)
      .where(and(inArray(issues.teamId, teamIds), isNotNull(issues.assigneeId))),
    db
      .select({
        issueId: activity.issueId,
        completedAt: sql<Date>`max(${activity.createdAt})`,
      })
      .from(activity)
      .innerJoin(issues, eq(issues.id, activity.issueId))
      .where(and(inArray(issues.teamId, teamIds), eq(issues.status, "done"), like(activity.text, "% to Done")))
      .groupBy(activity.issueId),
  ]);

  const completedAtByIssue = new Map<string, Date>();
  for (const row of doneActivityRows) {
    if (row.completedAt) completedAtByIssue.set(row.issueId, new Date(row.completedAt));
  }

  type Acc = {
    completed: number;
    open: number;
    onTime: number;
    totalMs: number;
    speedBonus: number;
  };
  const stats = new Map<string, Acc>();
  const touch = (key: string): Acc => {
    let a = stats.get(key);
    if (!a) {
      a = { completed: 0, open: 0, onTime: 0, totalMs: 0, speedBonus: 0 };
      stats.set(key, a);
    }
    return a;
  };

  for (const row of issueRows) {
    if (!row.assigneeId) continue;
    const key = `${row.teamId}:${row.assigneeId}`;
    if (OPEN_STATUSES.includes(row.status)) {
      touch(key).open += 1;
      continue;
    }
    if (row.status !== "done") continue;
    const a = touch(key);
    const doneAt = completedAtByIssue.get(row.id) ?? new Date(row.updatedAt);
    const durationMs = Math.max(0, doneAt.getTime() - new Date(row.createdAt).getTime());
    a.completed += 1;
    a.totalMs += durationMs;
    a.speedBonus += speedBonusFor(durationMs);
    if (row.dueDate && doneAt.toISOString().slice(0, 10) <= row.dueDate) {
      a.onTime += 1;
    }
  }

  const membersByTeam = Map.groupBy(memberRows, (m) => m.teamId);
  return myTeams.map((team) => {
    const entries: RankEntry[] = (membersByTeam.get(team.id) ?? [])
      .map((m) => {
        const a = stats.get(`${team.id}:${m.id}`);
        const completed = a?.completed ?? 0;
        const speedBonus = a?.speedBonus ?? 0;
        const score = completed * 100 + speedBonus;
        return {
          rank: 0,
          id: m.id,
          name: m.name,
          username: m.username,
          avatarUrl: m.avatarUrl,
          role: m.role,
          completed,
          open: a?.open ?? 0,
          onTime: a?.onTime ?? 0,
          avgCompletionMs: completed > 0 ? Math.round((a?.totalMs ?? 0) / completed) : null,
          speedBonus,
          score,
        };
      })
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.completed !== a.completed) return b.completed - a.completed;
        const aMs = a.avgCompletionMs ?? Number.POSITIVE_INFINITY;
        const bMs = b.avgCompletionMs ?? Number.POSITIVE_INFINITY;
        if (aMs !== bMs) return aMs - bMs;
        return a.name.localeCompare(b.name);
      })
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

    return { ...team, entries };
  });
}
