import { and, asc, desc, eq, gte, inArray, isNotNull, lte } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "@/db";
import { dailyUpdates, issues, teamMembers, teams, users } from "@/db/schema";
import { buildMonthDays, formatUtcDateKey, parseMonthKey, type DayStatus, type MonthDay, type NoteColor } from "../daily-dates";
import { dailyUpdateSchema, monthKeySchema } from "../validation";
import { getRankBoard, teamsFor, type Actor, type RankEntry, type Team } from "./access";

export type DailyUpdateEntry = {
  id: string;
  userId: string;
  workDate: string;
  status: "work" | "leave";
  content: string;
  blockers: string;
  noteColor: NoteColor;
  updatedAt: string;
};

export type MemberDayRecord = MonthDay & {
  effectiveStatus: DayStatus;
  content: string;
  blockers: string;
  noteColor: NoteColor;
  updatedAt: string | null;
};

export type MemberIssueRecord = {
  identifier: string;
  title: string;
  status: string;
  priority: number;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MemberPerformance = {
  id: string;
  name: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  role: "admin" | "member";
  teamId: string;
  teamKey: string;
  teamName: string;
  teamColor: string;
  rank: RankEntry;
  workingDays: number;
  elapsedWorkingDays: number;
  loggedWorkDays: number;
  weekdayWorkDays: number;
  weekendWorkDays: number;
  weekdayLeaveDays: number;
  weekendLeaveDays: number;
  missedDays: number;
  updateRatePct: number | null;
  streak: number;
  days: MemberDayRecord[];
  issues: MemberIssueRecord[];
  issuesCompletedInMonth: number;
  issuesOpen: number;
};

export type TeamPerformanceGroup = Team & {
  members: MemberPerformance[];
  totalCompleted: number;
  totalLoggedWork: number;
  totalLeaveDays: number;
  totalMissedDays: number;
  avgScore: number;
  avgUpdateRatePct: number | null;
};

export type TeamPerformanceReport = {
  month: string;
  today: string;
  workingDays: number;
  elapsedWorkingDays: number;
  weekendDays: number;
  generatedAt: string;
  teams: TeamPerformanceGroup[];
};

const VALID_COLORS = new Set<NoteColor>(["yellow", "pink", "mint", "sky"]);
const safeColor = (raw: string): NoteColor => (VALID_COLORS.has(raw as NoteColor) ? (raw as NoteColor) : "yellow");

export async function listMyDailyUpdates(user: Actor, monthKey?: string): Promise<DailyUpdateEntry[]> {
  const db = await getDb();
  const where = monthKey && monthKeySchema.safeParse(monthKey).success
    ? (() => {
        const { start, end } = buildMonthDays(monthKey);
        return and(eq(dailyUpdates.userId, user.id), gte(dailyUpdates.workDate, start), lte(dailyUpdates.workDate, end));
      })()
    : eq(dailyUpdates.userId, user.id);

  const rows = await db
    .select()
    .from(dailyUpdates)
    .where(where)
    .orderBy(desc(dailyUpdates.workDate));

  return rows.map((r) => ({
    id: r.id,
    userId: r.userId,
    workDate: r.workDate,
    status: r.status,
    content: r.content,
    blockers: r.blockers,
    noteColor: safeColor(r.noteColor),
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function saveDailyUpdate(user: Actor, raw: z.input<typeof dailyUpdateSchema>): Promise<DailyUpdateEntry> {
  const input = dailyUpdateSchema.parse(raw);
  const db = await getDb();
  const now = new Date();

  const [row] = await db
    .insert(dailyUpdates)
    .values({
      userId: user.id,
      workDate: input.workDate,
      status: input.status,
      content: input.content,
      blockers: input.blockers,
      noteColor: input.noteColor,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [dailyUpdates.userId, dailyUpdates.workDate],
      set: {
        status: input.status,
        content: input.content,
        blockers: input.blockers,
        noteColor: input.noteColor,
        updatedAt: now,
      },
    })
    .returning();

  return {
    id: row.id,
    userId: row.userId,
    workDate: row.workDate,
    status: row.status,
    content: row.content,
    blockers: row.blockers,
    noteColor: safeColor(row.noteColor),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function deleteDailyUpdate(user: Actor, workDate: string): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(workDate)) return;
  const db = await getDb();
  await db.delete(dailyUpdates).where(and(eq(dailyUpdates.userId, user.id), eq(dailyUpdates.workDate, workDate)));
}

function buildDayRecords(
  days: MonthDay[],
  today: string,
  entryByDate: Map<string, DailyUpdateEntry>,
): {
  records: MemberDayRecord[];
  workingDays: number;
  elapsedWorkingDays: number;
  loggedWorkDays: number;
  weekdayWorkDays: number;
  weekendWorkDays: number;
  weekdayLeaveDays: number;
  weekendLeaveDays: number;
  missedDays: number;
  updateRatePct: number | null;
  streak: number;
} {
  let workingDays = 0;
  let elapsedWorkingDays = 0;
  let loggedWorkDays = 0;
  let weekdayWorkDays = 0;
  let weekendWorkDays = 0;
  let weekdayLeaveDays = 0;
  let weekendLeaveDays = 0;
  let missedDays = 0;

  const records: MemberDayRecord[] = days.map((d) => {
    const saved = entryByDate.get(d.date);
    if (!d.isWeekend) workingDays += 1;
    if (!d.isWeekend && d.date <= today) elapsedWorkingDays += 1;

    if (saved?.status === "work") {
      loggedWorkDays += 1;
      if (d.isWeekend) weekendWorkDays += 1;
      else weekdayWorkDays += 1;
      return {
        ...d,
        effectiveStatus: "work",
        content: saved.content,
        blockers: saved.blockers,
        noteColor: saved.noteColor,
        updatedAt: saved.updatedAt,
      };
    }

    if (saved?.status === "leave") {
      if (d.isWeekend) weekendLeaveDays += 1;
      else weekdayLeaveDays += 1;
      return {
        ...d,
        effectiveStatus: "leave",
        content: saved.content,
        blockers: saved.blockers,
        noteColor: saved.noteColor,
        updatedAt: saved.updatedAt,
      };
    }

    if (d.isWeekend) {
      return { ...d, effectiveStatus: "weekend", content: "", blockers: "", noteColor: "yellow", updatedAt: null };
    }

    if (d.date < today) {
      missedDays += 1;
      return { ...d, effectiveStatus: "missed", content: "", blockers: "", noteColor: "yellow", updatedAt: null };
    }

    return { ...d, effectiveStatus: "upcoming", content: "", blockers: "", noteColor: "yellow", updatedAt: null };
  });

  // Rate excludes explicit weekday leave days so taking PTO does not penalize compliance.
  const expectedWorkDays = Math.max(0, elapsedWorkingDays - weekdayLeaveDays);
  const updateRatePct =
    expectedWorkDays > 0 ? Math.min(100, Math.round((weekdayWorkDays / expectedWorkDays) * 100)) : null;

  // Consecutive work days up to today (skipping weekend/explicit leave days).
  let streak = 0;
  for (let i = records.length - 1; i >= 0; i--) {
    const r = records[i];
    if (r.date > today) continue;
    if (r.effectiveStatus === "work") {
      streak += 1;
    } else if (r.effectiveStatus === "leave" || r.effectiveStatus === "weekend" || r.date === today) {
      continue;
    } else {
      break;
    }
  }

  return {
    records,
    workingDays,
    elapsedWorkingDays,
    loggedWorkDays,
    weekdayWorkDays,
    weekendWorkDays,
    weekdayLeaveDays,
    weekendLeaveDays,
    missedDays,
    updateRatePct,
    streak,
  };
}

/** Combined monthly team performance report: rank score + daily work logs + assigned issues. Strictly scoped via teamsFor. */
export async function getTeamPerformance(
  user: Actor,
  rawMonth?: string | null,
  teamIdFilter?: string,
): Promise<TeamPerformanceReport> {
  const now = new Date();
  const month = parseMonthKey(rawMonth, now);
  const today = formatUtcDateKey(now);
  const { start, end, days } = buildMonthDays(month);
  const workingDays = days.filter((d) => !d.isWeekend).length;
  const elapsedWorkingDays = days.filter((d) => !d.isWeekend && d.date <= today).length;
  const weekendDays = days.filter((d) => d.isWeekend).length;

  const accessible = await teamsFor(user);
  const scopedTeams = teamIdFilter ? accessible.filter((t) => t.id === teamIdFilter) : accessible;
  if (!scopedTeams.length) {
    return {
      month,
      today,
      workingDays,
      elapsedWorkingDays,
      weekendDays,
      generatedAt: now.toISOString(),
      teams: [],
    };
  }

  const teamIds = scopedTeams.map((t) => t.id);
  const db = await getDb();

  const [rankBoards, memberRows, issueRows] = await Promise.all([
    getRankBoard({ id: user.id, role: user.role, teams: scopedTeams }, "all"),
    db
      .select({
        teamId: teamMembers.teamId,
        id: users.id,
        name: users.name,
        username: users.username,
        email: users.email,
        avatarUrl: users.avatarUrl,
        role: users.role,
      })
      .from(teamMembers)
      .innerJoin(users, eq(users.id, teamMembers.userId))
      .where(and(inArray(teamMembers.teamId, teamIds), eq(users.active, true)))
      .orderBy(asc(users.name)),
    db
      .select({
        teamId: issues.teamId,
        teamKey: teams.key,
        assigneeId: issues.assigneeId,
        number: issues.number,
        title: issues.title,
        status: issues.status,
        priority: issues.priority,
        dueDate: issues.dueDate,
        createdAt: issues.createdAt,
        updatedAt: issues.updatedAt,
      })
      .from(issues)
      .innerJoin(teams, eq(teams.id, issues.teamId))
      .where(and(inArray(issues.teamId, teamIds), isNotNull(issues.assigneeId)))
      .orderBy(desc(issues.updatedAt)),
  ]);

  const userIds = [...new Set(memberRows.map((m) => m.id))];
  const updateRows = userIds.length
    ? await db
        .select()
        .from(dailyUpdates)
        .where(
          and(
            inArray(dailyUpdates.userId, userIds),
            gte(dailyUpdates.workDate, start),
            lte(dailyUpdates.workDate, end),
          ),
        )
        .orderBy(asc(dailyUpdates.workDate))
    : [];

  const updatesByUser = new Map<string, Map<string, DailyUpdateEntry>>();
  for (const r of updateRows) {
    let map = updatesByUser.get(r.userId);
    if (!map) {
      map = new Map();
      updatesByUser.set(r.userId, map);
    }
    map.set(r.workDate, {
      id: r.id,
      userId: r.userId,
      workDate: r.workDate,
      status: r.status,
      content: r.content,
      blockers: r.blockers,
      noteColor: safeColor(r.noteColor),
      updatedAt: r.updatedAt.toISOString(),
    });
  }

  const emailByUser = new Map(memberRows.map((m) => [m.id, m.email]));
  const issuesByTeamUser = new Map<string, MemberIssueRecord[]>();
  for (const row of issueRows) {
    if (!row.assigneeId) continue;
    const key = `${row.teamId}:${row.assigneeId}`;
    let list = issuesByTeamUser.get(key);
    if (!list) {
      list = [];
      issuesByTeamUser.set(key, list);
    }
    list.push({
      identifier: `${row.teamKey}-${row.number}`,
      title: row.title,
      status: row.status,
      priority: row.priority,
      dueDate: row.dueDate,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    });
  }

  const monthPrefix = `${month}-`;

  const resultTeams: TeamPerformanceGroup[] = rankBoards.map((board) => {
    const members: MemberPerformance[] = board.entries.map((entry) => {
      const isAdmin = entry.role === "admin";
      const userMap = isAdmin ? new Map<string, DailyUpdateEntry>() : (updatesByUser.get(entry.id) ?? new Map<string, DailyUpdateEntry>());
      const dayStats = isAdmin
        ? {
            records: days.map((d) => ({
              ...d,
              effectiveStatus: (d.isWeekend ? "weekend" : "upcoming") as DayStatus,
              content: "",
              blockers: "",
              noteColor: "yellow" as NoteColor,
              updatedAt: null,
            })),
            workingDays,
            elapsedWorkingDays,
            loggedWorkDays: 0,
            weekdayWorkDays: 0,
            weekendWorkDays: 0,
            weekdayLeaveDays: 0,
            weekendLeaveDays: 0,
            missedDays: 0,
            updateRatePct: null,
            streak: 0,
          }
        : buildDayRecords(days, today, userMap);
      const memberIssues = issuesByTeamUser.get(`${board.id}:${entry.id}`) ?? [];
      const issuesCompletedInMonth = memberIssues.filter(
        (i) => i.status === "done" && i.updatedAt.startsWith(monthPrefix),
      ).length;
      const issuesOpen = memberIssues.filter(
        (i) => i.status !== "done" && i.status !== "canceled",
      ).length;

      return {
        id: entry.id,
        name: entry.name,
        username: entry.username,
        email: emailByUser.get(entry.id) ?? "",
        avatarUrl: entry.avatarUrl,
        role: entry.role,
        teamId: board.id,
        teamKey: board.key,
        teamName: board.name,
        teamColor: board.color,
        rank: entry,
        workingDays: dayStats.workingDays,
        elapsedWorkingDays: dayStats.elapsedWorkingDays,
        loggedWorkDays: dayStats.loggedWorkDays,
        weekdayWorkDays: dayStats.weekdayWorkDays,
        weekendWorkDays: dayStats.weekendWorkDays,
        weekdayLeaveDays: dayStats.weekdayLeaveDays,
        weekendLeaveDays: dayStats.weekendLeaveDays,
        missedDays: dayStats.missedDays,
        updateRatePct: dayStats.updateRatePct,
        streak: dayStats.streak,
        days: dayStats.records,
        issues: memberIssues,
        issuesCompletedInMonth,
        issuesOpen,
      };
    });

    const activeScores = members.filter((m) => m.rank.completed > 0).map((m) => m.rank.score);
    const rates = members.map((m) => m.updateRatePct).filter((v): v is number => v !== null);

    return {
      id: board.id,
      key: board.key,
      name: board.name,
      color: board.color,
      members,
      totalCompleted: board.totalCompleted,
      totalLoggedWork: members.reduce((s, m) => s + m.loggedWorkDays, 0),
      totalLeaveDays: members.reduce((s, m) => s + m.weekdayLeaveDays + m.weekendLeaveDays, 0),
      totalMissedDays: members.reduce((s, m) => s + m.missedDays, 0),
      avgScore: activeScores.length ? Math.round(activeScores.reduce((s, n) => s + n, 0) / activeScores.length) : 0,
      avgUpdateRatePct: rates.length ? Math.round(rates.reduce((s, n) => s + n, 0) / rates.length) : null,
    };
  });

  return {
    month,
    today,
    workingDays,
    elapsedWorkingDays,
    weekendDays,
    generatedAt: now.toISOString(),
    teams: resultTeams,
  };
}
