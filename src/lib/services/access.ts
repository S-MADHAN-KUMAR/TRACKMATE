import { and, asc, eq, inArray, isNotNull, like, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { activity, issues, teamMembers, teams, users } from "@/db/schema";
import { OPEN_STATUSES } from "../constants";
import { AppError } from "../errors";
import {
  confidenceFor,
  explainRankEntry,
  MIN_IMPACT_ANCHOR,
  ONTIME_PRIOR_RATE,
  ONTIME_PRIOR_WEIGHT,
  periodCutoff,
  priorityWeightFor,
  QUALITY_PRIOR_RATE,
  QUALITY_PRIOR_WEIGHT,
  RANK_MAX_POINTS,
  recencyWeightFor,
  reopenMultiplierFor,
  SPEED_PRIOR_SCORE,
  SPEED_PRIOR_WEIGHT,
  speedEfficiencyFor,
  tierFor,
  type ConfidenceLevel,
  type PerformanceTier,
  type RankPeriod,
} from "../ranking";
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
  score: number;
  tier: PerformanceTier;
  confidence: ConfidenceLevel;
  completed: number;
  open: number;
  urgentOrHigh: number;
  reopened: number;
  reopenedOpen: number;
  withDueDate: number;
  onTime: number;
  weightedImpact: number;
  firstTimeRightPct: number | null;
  onTimePct: number | null;
  avgCycleMs: number | null;
  usedCycleTimeCount: number;
  avgSpeedEffPct: number | null;
  impactScore: number;
  speedScore: number;
  onTimeScore: number;
  qualityScore: number;
  reasons: string[];
  cautions: string[];
  summary: string;
};

export type TeamRankBoard = Team & {
  period: RankPeriod;
  teamMaxImpact: number;
  impactAnchor: number;
  totalCompleted: number;
  generatedAt: string;
  entries: RankEntry[];
};

/**
 * Per-team leaderboard ranked by a fair 4-pillar composite index (0–1000):
 * 40% Weighted Impact (priority × reopen penalty × recency) +
 * 20% Cycle Speed Efficiency (priority-adjusted log decay + Bayesian smoothing) +
 * 20% On-Time Reliability (Beta-Binomial Bayesian smoothing) +
 * 20% First-Time-Right Quality (reopen penalty + Bayesian smoothing).
 * Strictly scoped via teamsFor.
 */
export async function getRankBoard(user: Actor, period: RankPeriod = "all"): Promise<TeamRankBoard[]> {
  const myTeams = await teamsFor(user);
  if (!myTeams.length) return [];
  const teamIds = myTeams.map((t) => t.id);
  const db = await getDb();
  const now = new Date();
  const cutoff = periodCutoff(period, now);

  const [memberRows, issueRows, activityRows] = await Promise.all([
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
        priority: issues.priority,
        dueDate: issues.dueDate,
        createdAt: issues.createdAt,
        updatedAt: issues.updatedAt,
      })
      .from(issues)
      .where(and(inArray(issues.teamId, teamIds), isNotNull(issues.assigneeId))),
    db
      .select({
        issueId: activity.issueId,
        text: activity.text,
        createdAt: activity.createdAt,
      })
      .from(activity)
      .innerJoin(issues, eq(issues.id, activity.issueId))
      .where(
        and(
          inArray(issues.teamId, teamIds),
          isNotNull(issues.assigneeId),
          or(
            like(activity.text, "% to Done"),
            like(activity.text, "% to In progress"),
            like(activity.text, "% to In review"),
            like(activity.text, "moved it from Done to %"),
          ),
        ),
      ),
  ]);

  const completedAtByIssue = new Map<string, Date>();
  const startedAtByIssue = new Map<string, Date>();
  const reopenCountByIssue = new Map<string, number>();

  for (const row of activityRows) {
    const ts = new Date(row.createdAt);
    const isReopen = row.text.startsWith("moved it from Done to ") && !row.text.endsWith(" to Canceled");
    if (isReopen) {
      reopenCountByIssue.set(row.issueId, (reopenCountByIssue.get(row.issueId) ?? 0) + 1);
    }
    if (row.text.endsWith(" to Done")) {
      const prev = completedAtByIssue.get(row.issueId);
      if (!prev || ts > prev) completedAtByIssue.set(row.issueId, ts);
    } else if (!isReopen && (row.text.endsWith(" to In progress") || row.text.endsWith(" to In review"))) {
      const prev = startedAtByIssue.get(row.issueId);
      if (!prev || ts < prev) startedAtByIssue.set(row.issueId, ts);
    }
  }

  type Acc = {
    completed: number;
    open: number;
    urgentOrHigh: number;
    reopened: number;
    reopenedOpen: number;
    withDueDate: number;
    onTime: number;
    weightedImpact: number;
    totalCycleMs: number;
    usedCycleTimeCount: number;
    speedEffSum: number;
  };

  const stats = new Map<string, Acc>();
  const touch = (key: string): Acc => {
    let a = stats.get(key);
    if (!a) {
      a = {
        completed: 0,
        open: 0,
        urgentOrHigh: 0,
        reopened: 0,
        reopenedOpen: 0,
        withDueDate: 0,
        onTime: 0,
        weightedImpact: 0,
        totalCycleMs: 0,
        usedCycleTimeCount: 0,
        speedEffSum: 0,
      };
      stats.set(key, a);
    }
    return a;
  };

  for (const row of issueRows) {
    if (!row.assigneeId) continue;
    const key = `${row.teamId}:${row.assigneeId}`;
    const reopens = reopenCountByIssue.get(row.id) ?? 0;

    if (OPEN_STATUSES.includes(row.status)) {
      const a = touch(key);
      a.open += 1;
      if (reopens > 0) a.reopenedOpen += 1;
      continue;
    }
    if (row.status !== "done") continue;

    const doneAt = completedAtByIssue.get(row.id) ?? new Date(row.updatedAt);
    if (cutoff && doneAt < cutoff) continue;

    const a = touch(key);
    const createdAt = new Date(row.createdAt);
    const startedAt = startedAtByIssue.get(row.id);
    const hasCycle = !!startedAt && startedAt <= doneAt && startedAt >= createdAt;
    const durationMs = Math.max(0, doneAt.getTime() - (hasCycle ? startedAt.getTime() : createdAt.getTime()));

    a.completed += 1;
    if (row.priority === 1 || row.priority === 2) a.urgentOrHigh += 1;
    if (reopens > 0) a.reopened += 1;

    a.weightedImpact += priorityWeightFor(row.priority) * reopenMultiplierFor(reopens) * recencyWeightFor(doneAt, now);
    a.totalCycleMs += durationMs;
    if (hasCycle) a.usedCycleTimeCount += 1;
    a.speedEffSum += speedEfficiencyFor(durationMs, row.priority);

    if (row.dueDate) {
      a.withDueDate += 1;
      if (doneAt.toISOString().slice(0, 10) <= row.dueDate) {
        a.onTime += 1;
      }
    }
  }

  const membersByTeam = Map.groupBy(memberRows, (m) => m.teamId);
  const generatedAt = now.toISOString();

  return myTeams.map((team) => {
    const members = membersByTeam.get(team.id) ?? [];
    const rawImpacts = members.map((m) => stats.get(`${team.id}:${m.id}`)?.weightedImpact ?? 0);
    const teamMaxImpact = rawImpacts.length ? Math.max(...rawImpacts) : 0;
    const impactAnchor = Math.max(teamMaxImpact, MIN_IMPACT_ANCHOR);

    const ranked = members
      .map((m) => {
        const a = stats.get(`${team.id}:${m.id}`);
        const completed = a?.completed ?? 0;
        const open = a?.open ?? 0;
        const urgentOrHigh = a?.urgentOrHigh ?? 0;
        const reopened = a?.reopened ?? 0;
        const reopenedOpen = a?.reopenedOpen ?? 0;
        const withDueDate = a?.withDueDate ?? 0;
        const onTime = a?.onTime ?? 0;
        const weightedImpact = Math.round((a?.weightedImpact ?? 0) * 100) / 100;
        const usedCycleTimeCount = a?.usedCycleTimeCount ?? 0;
        const avgCycleMs = completed > 0 ? Math.round((a?.totalCycleMs ?? 0) / completed) : null;
        const avgSpeedEffPct = completed > 0 ? Math.round(((a?.speedEffSum ?? 0) / completed) * 100) : null;
        const firstTimeRightPct = completed > 0 ? Math.round(((completed - reopened) / completed) * 100) : null;
        const onTimePct = withDueDate > 0 ? Math.round((onTime / withDueDate) * 100) : null;

        let impactScore = 0;
        let speedScore = 0;
        let onTimeScore = 0;
        let qualityScore = 0;

        if (completed > 0) {
          const impactNorm = Math.min(1, (a?.weightedImpact ?? 0) / impactAnchor);
          const rawSpeed = ((a?.speedEffSum ?? 0) / completed) * 100;
          const speedBayes = (completed * rawSpeed + SPEED_PRIOR_WEIGHT * SPEED_PRIOR_SCORE) / (completed + SPEED_PRIOR_WEIGHT);
          const onTimeBayes = ((onTime + ONTIME_PRIOR_WEIGHT * ONTIME_PRIOR_RATE) / (withDueDate + ONTIME_PRIOR_WEIGHT)) * 100;
          const qualityBayes =
            ((completed - reopened + QUALITY_PRIOR_WEIGHT * QUALITY_PRIOR_RATE) / (completed + reopenedOpen + QUALITY_PRIOR_WEIGHT)) * 100;

          impactScore = Math.round((impactNorm * RANK_MAX_POINTS.impact));
          speedScore = Math.round(((speedBayes / 100) * RANK_MAX_POINTS.speed));
          onTimeScore = Math.round(((onTimeBayes / 100) * RANK_MAX_POINTS.onTime));
          qualityScore = Math.round(((qualityBayes / 100) * RANK_MAX_POINTS.quality));
        }

        const score = impactScore + speedScore + onTimeScore + qualityScore;
        return {
          rank: 0,
          id: m.id,
          name: m.name,
          username: m.username,
          avatarUrl: m.avatarUrl,
          role: m.role,
          score,
          tier: tierFor(score, completed),
          confidence: confidenceFor(completed),
          completed,
          open,
          urgentOrHigh,
          reopened,
          reopenedOpen,
          withDueDate,
          onTime,
          weightedImpact,
          firstTimeRightPct,
          onTimePct,
          avgCycleMs,
          usedCycleTimeCount,
          avgSpeedEffPct,
          impactScore,
          speedScore,
          onTimeScore,
          qualityScore,
        };
      })
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.weightedImpact !== a.weightedImpact) return b.weightedImpact - a.weightedImpact;
        if (b.completed !== a.completed) return b.completed - a.completed;
        const aFtr = a.firstTimeRightPct ?? -1;
        const bFtr = b.firstTimeRightPct ?? -1;
        if (bFtr !== aFtr) return bFtr - aFtr;
        const aMs = a.avgCycleMs ?? Number.POSITIVE_INFINITY;
        const bMs = b.avgCycleMs ?? Number.POSITIVE_INFINITY;
        if (aMs !== bMs) return aMs - bMs;
        return a.name.localeCompare(b.name);
      });

    const entries: RankEntry[] = ranked.map((entry, idx) => {
      const rank = idx + 1;
      const explained = explainRankEntry({
        ...entry,
        rank,
        teamKey: team.key,
        teamMaxImpact,
      });
      return { ...entry, rank, ...explained };
    });

    const totalCompleted = entries.reduce((sum, e) => sum + e.completed, 0);
    return {
      ...team,
      period,
      teamMaxImpact: Math.round(teamMaxImpact * 100) / 100,
      impactAnchor: Math.round(impactAnchor * 100) / 100,
      totalCompleted,
      generatedAt,
      entries,
    };
  });
}
