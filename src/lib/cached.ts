import "server-only";
import { unstable_cache } from "next/cache";
import { assertTeam, getRankBoard, listYourTeams, teamsFor, type Actor, type Team } from "./services/access";
import { listAudit, listLabels, listTeams } from "./services/admin";
import { getDashboardData } from "./services/dashboard";
import {
  getIssue,
  inbox,
  listByStatus,
  loadTeamMeta,
  myOpenIssues,
  unreadCount,
  type Filters,
} from "./services/issues";
import { listProjects } from "./services/projects";
import { getTeamPerformance, listMyDailyUpdates } from "./services/daily-updates";
import type { RankPeriod } from "./ranking";

/** Cleared whenever people, teams, projects or labels change. */
export const META_TAG = "meta";
/** Cleared whenever issues, comments, activity or notifications change (and whenever META_TAG changes). */
export const ISSUES_TAG = "issues";
/** Cleared whenever a daily work update or leave entry changes. */
export const DAILY_TAG = "daily-updates";

const keyOfTeams = (teams: Team[]) => teams.map((t) => t.id).sort().join(",");
const normalizeTeams = (teams: Team[]) => [...teams].sort((a, b) => a.id.localeCompare(b.id));
const normalizeFilters = (f: Filters) =>
  JSON.stringify([f.assignee ?? "", f.priority ?? "", f.label ?? "", f.project ?? "", (f.q ?? "").trim()]);

// Time limits cover changes made outside Server Actions (e.g. CLI scripts or another server instance).
const loadMetaCached = unstable_cache(loadTeamMeta, ["team-meta"], { tags: [META_TAG], revalidate: 300 });

const loadDashboardCached = unstable_cache(
  async (userId: string, role: Actor["role"], teams: Team[]) =>
    getDashboardData({ id: userId, role, teams }),
  ["dashboard"],
  { tags: [ISSUES_TAG, META_TAG], revalidate: 60 },
);

const loadBoardCached = unstable_cache(
  async (viewerId: string, role: Actor["role"], teamId: string, teamKey: string, teamName: string, teamColor: string, filtersJson: string, perStatus: number) => {
    const [assignee, priority, label, project, q] = JSON.parse(filtersJson) as [string, string, string, string, string];
    return listByStatus(
      { id: viewerId, role, teams: [{ id: teamId, key: teamKey, name: teamName, color: teamColor }] },
      teamId,
      {
        assignee: assignee || undefined,
        priority: priority || undefined,
        label: label || undefined,
        project: project || undefined,
        q: q || undefined,
      },
      perStatus,
    );
  },
  ["team-board"],
  { tags: [ISSUES_TAG, META_TAG], revalidate: 60 },
);

const loadMyIssuesCached = unstable_cache(
  async (userId: string, role: Actor["role"], teams: Team[]) =>
    myOpenIssues({ id: userId, role, teams }),
  ["my-issues"],
  { tags: [ISSUES_TAG, META_TAG], revalidate: 60 },
);

const loadProjectsCached = unstable_cache(
  async (role: Actor["role"], teams: Team[]) =>
    listProjects({ id: "", role, teams }),
  ["projects"],
  { tags: [ISSUES_TAG, META_TAG], revalidate: 120 },
);

const loadYourTeamsCached = unstable_cache(
  async (role: Actor["role"], teams: Team[]) =>
    listYourTeams({ id: "", role, teams }),
  ["your-teams"],
  { tags: [ISSUES_TAG, META_TAG], revalidate: 120 },
);

const loadRankBoardCached = unstable_cache(
  async (role: Actor["role"], teams: Team[], period: RankPeriod) =>
    getRankBoard({ id: "", role, teams }, period),
  ["rank-board"],
  { tags: [ISSUES_TAG, META_TAG], revalidate: 120 },
);

const loadInboxCached = unstable_cache(
  async (userId: string, role: Actor["role"], teams: Team[]) =>
    inbox({ id: userId, role, teams }),
  ["inbox"],
  { tags: [ISSUES_TAG, META_TAG], revalidate: 30 },
);

const loadUnreadCached = unstable_cache(
  async (userId: string, teamIdsKey: string) => {
    const teamIds = teamIdsKey ? teamIdsKey.split(",") : [];
    return unreadCount({ id: userId, role: "member" }, teamIds);
  },
  ["unread-count"],
  { tags: [ISSUES_TAG, META_TAG], revalidate: 30 },
);

const loadIssueCached = unstable_cache(
  async (userId: string, role: Actor["role"], teamId: string, teamKey: string, teamName: string, teamColor: string, identifier: string) =>
    getIssue(
      { id: userId, role, teams: [{ id: teamId, key: teamKey, name: teamName, color: teamColor }] },
      identifier,
    ),
  ["issue-detail"],
  { tags: [ISSUES_TAG, META_TAG], revalidate: 60 },
);

const loadAdminTeamsCached = unstable_cache(
  async () => listTeams({ id: "", role: "admin" }),
  ["admin-teams"],
  { tags: [ISSUES_TAG, META_TAG], revalidate: 60 },
);

const loadAdminLabelsCached = unstable_cache(
  async () => listLabels({ id: "", role: "admin" }),
  ["admin-labels"],
  { tags: [META_TAG], revalidate: 300 },
);

const loadAdminAuditCached = unstable_cache(
  async () => listAudit({ id: "", role: "admin" }),
  ["admin-audit"],
  { tags: [ISSUES_TAG, META_TAG], revalidate: 30 },
);

const loadMyDailyCached = unstable_cache(
  async (userId: string) => listMyDailyUpdates({ id: userId, role: "member" }),
  ["my-daily-updates"],
  { tags: [DAILY_TAG], revalidate: 60 },
);

const loadTeamPerfCached = unstable_cache(
  async (role: Actor["role"], teams: Team[], month: string) =>
    getTeamPerformance({ id: "", role, teams }, month),
  ["team-performance"],
  { tags: [DAILY_TAG, ISSUES_TAG, META_TAG], revalidate: 60 },
);

/** A team's people, projects and labels, for display. Access is checked every time and never cached. */
export async function teamMetaCached(user: Actor, teamId: string) {
  await assertTeam(user, { id: teamId });
  return loadMetaCached(teamId);
}

export async function dashboardCached(user: Actor) {
  const teams = normalizeTeams(await teamsFor(user));
  return loadDashboardCached(user.id, user.role, teams);
}

export async function teamBoardCached(user: Actor, teamId: string, filters: Filters, perStatus: number) {
  const team = await assertTeam(user, { id: teamId });
  // Only scope cache by viewer when "me" filter is used so teammates share the cached board.
  const viewerId = filters.assignee === "me" ? user.id : "";
  return loadBoardCached(viewerId, user.role, team.id, team.key, team.name, team.color, normalizeFilters(filters), perStatus);
}

export async function myOpenIssuesCached(user: Actor) {
  const teams = normalizeTeams(await teamsFor(user));
  if (!teams.length) return [];
  return loadMyIssuesCached(user.id, user.role, teams);
}

export async function projectsCached(user: Actor) {
  const teams = normalizeTeams(await teamsFor(user));
  if (!teams.length) return [];
  return loadProjectsCached(user.role, teams);
}

export async function yourTeamsCached(user: Actor) {
  const teams = normalizeTeams(await teamsFor(user));
  if (!teams.length) return [];
  return loadYourTeamsCached(user.role, teams);
}

export async function rankBoardCached(user: Actor, period: RankPeriod = "all") {
  const teams = normalizeTeams(await teamsFor(user));
  if (!teams.length) return [];
  return loadRankBoardCached(user.role, teams, period);
}

export async function inboxCached(user: Actor) {
  const teams = normalizeTeams(await teamsFor(user));
  if (!teams.length) return [];
  return loadInboxCached(user.id, user.role, teams);
}

export async function unreadCountCached(user: Actor, teamIds: string[]) {
  if (!teamIds.length) return 0;
  return loadUnreadCached(user.id, keyOfTeams(teamIds.map((id) => ({ id, key: "", name: "", color: "" }))));
}

export async function issueCached(user: Actor, identifier: string) {
  const key = identifier.split("-")[0] ?? "";
  const team = await assertTeam(user, { key });
  const data = await loadIssueCached(user.id, user.role, team.id, team.key, team.name, team.color, identifier.toUpperCase());
  // unstable_cache JSON-serializes Date objects into ISO strings; revive fields consumed as Date.
  return {
    ...data,
    issue: {
      ...data.issue,
      createdAt: new Date(data.issue.createdAt),
      updatedAt: new Date(data.issue.updatedAt),
    },
    comments: data.comments.map((c) => ({ ...c, createdAt: new Date(c.createdAt) })),
    activity: data.activity.map((a) => ({ ...a, createdAt: new Date(a.createdAt) })),
  };
}

export async function adminTeamsCached(user: Actor) {
  if (user.role !== "admin") return listTeams(user);
  return loadAdminTeamsCached();
}

export async function adminLabelsCached(user: Actor) {
  if (user.role !== "admin") return listLabels(user);
  return loadAdminLabelsCached();
}

export async function adminAuditCached(user: Actor) {
  if (user.role !== "admin") return listAudit(user);
  const rows = await loadAdminAuditCached();
  return rows.map((r) => ({ ...r, createdAt: new Date(r.createdAt) }));
}

export async function myDailyUpdatesCached(user: Actor) {
  return loadMyDailyCached(user.id);
}

export async function teamPerformanceCached(user: Actor, month: string) {
  const teams = normalizeTeams(await teamsFor(user));
  if (!teams.length) return getTeamPerformance({ id: user.id, role: user.role, teams: [] }, month);
  return loadTeamPerfCached(user.role, teams, month);
}
