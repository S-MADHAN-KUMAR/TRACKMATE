"use client";
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crown,
  FileSpreadsheet,
  FileText,
  Flame,
} from "lucide-react";
import { PRIORITY_LABEL, STATUS_LABEL, type Status } from "@/lib/constants";
import { dayStatusLabel, monthLabel, shiftMonthKey, type DayStatus } from "@/lib/daily-dates";
import { formatDurationMs, RANK_MAX_POINTS } from "@/lib/ranking";
import type { MemberPerformance, TeamPerformanceReport } from "@/lib/services/daily-updates";
import { FastLink } from "./fast-link";
import { cardV, PastelAvatar, viewV, ViewHead } from "./fernly";

function statusPillCls(status: DayStatus): string {
  switch (status) {
    case "work":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
    case "leave":
      return "bg-amber-500/18 text-amber-700 dark:text-amber-300";
    case "weekend":
      return "bg-[var(--fy-muted)] text-[var(--fy-faint)]";
    case "missed":
      return "bg-rose-500/15 text-rose-700 dark:text-rose-300";
    case "upcoming":
      return "bg-[var(--fy-muted)] text-[var(--fy-muted-fg)]";
  }
}

function PillarBar({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-[var(--fy-muted-fg)]">{label}</span>
        <span className="font-semibold tabular-nums text-[var(--fy-fg)]">
          {value}
          <span className="font-normal text-[var(--fy-faint)]">/{max}</span>
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--fy-border)]">
        <div className="h-full rounded-full bg-[var(--fy-600)]" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function TeamPerformanceClient({
  report,
  isAdmin,
  viewerId,
  basePath = "/admin/team-performance",
}: {
  report: TeamPerformanceReport;
  isAdmin: boolean;
  viewerId: string;
  basePath?: string;
}) {
  const [selectedTeamId, setSelectedTeamId] = useState<string>("all");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState<Record<string, "daily" | "issues">>({});

  const visibleTeams =
    selectedTeamId === "all"
      ? report.teams
      : report.teams.filter((t) => t.id === selectedTeamId);

  const allMembers = useMemo<MemberPerformance[]>(
    () => visibleTeams.flatMap((t) => t.members),
    [visibleTeams],
  );

  const summary = useMemo(() => {
    const activeScores = allMembers.filter((m) => m.rank.completed > 0).map((m) => m.rank.score);
    const rates = allMembers.map((m) => m.updateRatePct).filter((v): v is number => v !== null);
    return {
      members: allMembers.length,
      completed: visibleTeams.reduce((s, t) => s + t.totalCompleted, 0),
      loggedWork: visibleTeams.reduce((s, t) => s + t.totalLoggedWork, 0),
      missed: visibleTeams.reduce((s, t) => s + t.totalMissedDays, 0),
      avgScore: activeScores.length ? Math.round(activeScores.reduce((s, n) => s + n, 0) / activeScores.length) : 0,
      avgRate: rates.length ? Math.round(rates.reduce((s, n) => s + n, 0) / rates.length) : null,
    };
  }, [allMembers, visibleTeams]);

  const exportAllUrl = (format: "xlsx" | "pdf") => {
    const sp = new URLSearchParams({ format, month: report.month });
    if (selectedTeamId !== "all") sp.set("teamId", selectedTeamId);
    return `/api/team-performance/export?${sp.toString()}`;
  };

  const exportMemberUrl = (m: MemberPerformance, format: "xlsx" | "pdf") => {
    const sp = new URLSearchParams({ format, month: report.month, teamId: m.teamId, memberId: m.id });
    return `/api/team-performance/export?${sp.toString()}`;
  };

  const prevMonth = shiftMonthKey(report.month, -1);
  const nextMonth = shiftMonthKey(report.month, 1);

  return (
    <motion.div variants={viewV} initial="hidden" animate="show" className="space-y-5">
      <ViewHead
        title="Team performance"
        sub={`Member progress, daily work updates, leave logs, and 4-pillar scores for ${monthLabel(report.month)}.`}
        id="tm-h-team-perf"
      >
        <div className="inline-flex items-center gap-1 rounded-lg bg-[var(--fy-card)] p-1 shadow-[inset_0_0_0_1px_var(--fy-border)]">
          <FastLink
            href={`${basePath}?month=${prevMonth}`}
            aria-label={`Previous month (${monthLabel(prevMonth)})`}
            className="fy-focus grid size-7 place-items-center rounded-md hover:bg-[var(--fy-muted)]"
          >
            <ChevronLeft className="size-4" />
          </FastLink>
          <span className="min-w-[116px] text-center text-[13px] font-semibold">
            {monthLabel(report.month)}
          </span>
          <FastLink
            href={`${basePath}?month=${nextMonth}`}
            aria-label={`Next month (${monthLabel(nextMonth)})`}
            className="fy-focus grid size-7 place-items-center rounded-md hover:bg-[var(--fy-muted)]"
          >
            <ChevronRight className="size-4" />
          </FastLink>
        </div>

        {isAdmin && report.teams.length > 0 ? (
          <>
            <a href={exportAllUrl("xlsx")} download className="btn fy-ghost h-9 px-3 text-[13.5px]">
              <FileSpreadsheet className="size-4" />
              All teams Excel
            </a>
            <a href={exportAllUrl("pdf")} download className="btn btn-primary h-9 px-3.5 text-[13.5px]">
              <FileText className="size-4" />
              All teams PDF
            </a>
          </>
        ) : null}
      </ViewHead>

      {report.teams.length > 1 ? (
        <div role="tablist" aria-label="Filter teams" className="flex flex-wrap gap-2">
          <button
            type="button"
            role="tab"
            aria-selected={selectedTeamId === "all"}
            onClick={() => setSelectedTeamId("all")}
            className={`fy-focus inline-flex h-8 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
              selectedTeamId === "all"
                ? "bg-[var(--fy-fg)] text-[var(--fy-card)]"
                : "bg-[var(--fy-card)] text-[var(--fy-muted-fg)] shadow-[inset_0_0_0_1px_var(--fy-border)] hover:text-[var(--fy-fg)]"
            }`}
          >
            All teams
            <span className="text-[11.5px] opacity-75 tabular-nums">{report.teams.length}</span>
          </button>
          {report.teams.map((t) => {
            const on = selectedTeamId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setSelectedTeamId(t.id)}
                className={`fy-focus inline-flex h-8 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
                  on
                    ? "bg-[var(--fy-fg)] text-[var(--fy-card)]"
                    : "bg-[var(--fy-card)] text-[var(--fy-muted-fg)] shadow-[inset_0_0_0_1px_var(--fy-border)] hover:text-[var(--fy-fg)]"
                }`}
              >
                <span aria-hidden style={{ background: t.color }} className="size-2 rounded-full" />
                {t.name}
                <span className="text-[11.5px] opacity-75 tabular-nums">{t.members.length}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Summary KPIs */}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: "Members", value: String(summary.members), hint: `${report.workingDays} work days / mo` },
          { label: "Completed issues", value: String(summary.completed), hint: "Across selected teams" },
          { label: "Avg score", value: summary.avgScore ? `${summary.avgScore}` : "0", hint: "Out of 1000" },
          { label: "Work days logged", value: String(summary.loggedWork), hint: "Submitted work entries" },
          { label: "Update compliance", value: summary.avgRate === null ? "—" : `${summary.avgRate}%`, hint: `${summary.missed} missed weekdays` },
        ].map((k) => (
          <div key={k.label} className="panel px-4 py-3.5">
            <dt className="text-[12px] font-medium text-[var(--fy-muted-fg)]">{k.label}</dt>
            <dd className="mt-1 text-[26px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{k.value}</dd>
            <p className="mt-1 text-[11.5px] text-[var(--fy-faint)]">{k.hint}</p>
          </div>
        ))}
      </dl>

      {report.teams.length === 0 ? (
        <motion.div variants={cardV} className="panel p-8 text-center text-[14.5px] text-[var(--fy-muted-fg)]">
          No active teams found. {isAdmin ? "Create a team in the admin console to track performance." : "Ask your admin to add you to a team."}
        </motion.div>
      ) : (
        <>
          {/* Per-Team Member Progress & Daily Logs */}
          <div className="space-y-5">
            {visibleTeams.map((team) => (
              <motion.section key={team.id} variants={cardV} className="panel overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--fy-border)] px-5 py-4">
                  <div className="flex items-center gap-2.5">
                    <span aria-hidden style={{ background: team.color }} className="size-2.5 rounded-full" />
                    <h2 className="text-[17px] font-semibold tracking-[-0.02em]">{team.name}</h2>
                    <span className="chip">{team.key}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[var(--fy-muted-fg)]">
                    <span className="tabular-nums">{team.totalCompleted} done · {team.totalLoggedWork} logs</span>
                    {isAdmin ? (
                      <>
                        <a
                          href={`/api/team-performance/export?format=xlsx&month=${report.month}&teamId=${team.id}`}
                          download
                          className="btn fy-ghost h-8 px-2.5 text-[12px]"
                        >
                          <FileSpreadsheet className="size-3.5" />
                          Team Excel
                        </a>
                        <a
                          href={`/api/team-performance/export?format=pdf&month=${report.month}&teamId=${team.id}`}
                          download
                          className="btn fy-ghost h-8 px-2.5 text-[12px]"
                        >
                          <FileText className="size-3.5" />
                          Team PDF
                        </a>
                      </>
                    ) : null}
                  </div>
                </div>

                {team.members.length === 0 ? (
                  <p className="p-8 text-center text-[14px] text-[var(--fy-muted-fg)]">
                    No active members in {team.name} yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] border-collapse">
                      <thead>
                        <tr className="border-b border-[var(--fy-border)] bg-[var(--fy-muted)]/60">
                          <th className="th w-16">Rank</th>
                          <th className="th">Member</th>
                          <th className="th text-right">Score</th>
                          <th className="th text-right">Issues</th>
                          <th className="th text-right">Work logged</th>
                          <th className="th text-right">Leave</th>
                          <th className="th text-right">Missed</th>
                          <th className="th text-right">Compliance</th>
                          <th className="th text-right">Export</th>
                          <th className="th w-12 text-right">All</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--fy-border)]">
                        {team.members.map((m) => {
                          const rowKey = `${team.id}:${m.id}`;
                          const isOpen = !!expanded[rowKey];
                          const tab = activeTab[rowKey] ?? "daily";
                          const canExport = isAdmin || m.id === viewerId;
                          const leaveCount = m.weekdayLeaveDays + m.weekendLeaveDays;
                          const loggedEntries = m.days.filter(
                            (d) => d.effectiveStatus !== "upcoming" && d.effectiveStatus !== "weekend",
                          );

                          return (
                            <FragmentRow
                              key={rowKey}
                              member={m}
                              isOpen={isOpen}
                              tab={tab}
                              canExport={canExport}
                              leaveCount={leaveCount}
                              loggedEntries={loggedEntries}
                              exportExcelHref={exportMemberUrl(m, "xlsx")}
                              exportPdfHref={exportMemberUrl(m, "pdf")}
                              onToggle={() => setExpanded((p) => ({ ...p, [rowKey]: !p[rowKey] }))}
                              onTab={(t) => setActiveTab((p) => ({ ...p, [rowKey]: t }))}
                            />
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </motion.section>
            ))}
          </div>
        </>
      )}
    </motion.div>
  );
}

function FragmentRow({
  member: m,
  isOpen,
  tab,
  canExport,
  leaveCount,
  loggedEntries,
  exportExcelHref,
  exportPdfHref,
  onToggle,
  onTab,
}: {
  member: MemberPerformance;
  isOpen: boolean;
  tab: "daily" | "issues";
  canExport: boolean;
  leaveCount: number;
  loggedEntries: MemberPerformance["days"];
  exportExcelHref: string;
  exportPdfHref: string;
  onToggle: () => void;
  onTab: (t: "daily" | "issues") => void;
}) {
  return (
    <>
      <tr className="transition-colors hover:bg-[var(--fy-muted)]/60">
        <td className="td font-semibold tabular-nums">
          {m.rank.completed > 0 && m.rank.rank <= 3 ? (
            <span className="inline-flex items-center gap-1">
              <Crown
                className="size-3.5"
                style={{
                  color:
                    m.rank.rank === 1 ? "#f59e0b" : m.rank.rank === 2 ? "#94a3b8" : "#d97706",
                }}
              />
              #{m.rank.rank}
            </span>
          ) : (
            <span className="text-[var(--fy-muted-fg)]">#{m.rank.rank}</span>
          )}
        </td>
        <td className="td">
          <div className="flex items-center gap-2.5">
            <PastelAvatar name={m.name} src={m.avatarUrl} size={32} />
            <div className="min-w-0">
              <p className="truncate font-medium text-[var(--fy-fg)]">{m.name}</p>
              <p className="flex items-center gap-1.5 truncate text-[12px] text-[var(--fy-faint)]">
                <span>@{m.username}</span>
                <span>·</span>
                <span>{m.rank.tier}</span>
                {m.streak > 0 ? (
                  <span className="inline-flex items-center gap-0.5 text-orange-500">
                    <Flame className="size-3" />
                    {m.streak}d
                  </span>
                ) : null}
              </p>
            </div>
          </div>
        </td>
        <td className="td text-right font-semibold tabular-nums">
          {m.rank.score}
          <span className="ml-0.5 text-[11.5px] font-normal text-[var(--fy-faint)]">/1000</span>
        </td>
        <td className="td text-right tabular-nums">
          <span className="font-medium">{m.rank.completed}</span>
          <span className="ml-1 text-[12px] text-[var(--fy-faint)]">({m.issuesOpen} open)</span>
        </td>
        <td className="td text-right font-medium tabular-nums text-emerald-700 dark:text-emerald-300">
          {m.loggedWorkDays}d
        </td>
        <td className="td text-right tabular-nums text-[var(--fy-muted-fg)]">
          {leaveCount}d
        </td>
        <td className={`td text-right tabular-nums ${m.missedDays > 0 ? "font-semibold text-rose-600 dark:text-rose-400" : "text-[var(--fy-faint)]"}`}>
          {m.missedDays}d
        </td>
        <td className="td text-right font-medium tabular-nums">
          {m.updateRatePct === null ? "—" : `${m.updateRatePct}%`}
        </td>
        <td className="td text-right">
          {canExport ? (
            <div className="inline-flex items-center gap-1">
              <a
                href={exportExcelHref}
                download
                title={`Download ${m.name}'s Excel report`}
                aria-label={`Download ${m.name} Excel report`}
                className="fy-focus inline-flex h-7 items-center gap-1 rounded-md border border-[var(--fy-border)] px-2 text-[11.5px] font-medium hover:bg-[var(--fy-soft)]"
              >
                <FileSpreadsheet className="size-3" />
                XLS
              </a>
              <a
                href={exportPdfHref}
                download
                title={`Download ${m.name}'s PDF report`}
                aria-label={`Download ${m.name} PDF report`}
                className="fy-focus inline-flex h-7 items-center gap-1 rounded-md border border-[var(--fy-border)] px-2 text-[11.5px] font-medium hover:bg-[var(--fy-soft)]"
              >
                <FileText className="size-3" />
                PDF
              </a>
            </div>
          ) : (
            <span className="text-[12px] text-[var(--fy-faint)]">—</span>
          )}
        </td>
        <td className="td w-12 text-right">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={isOpen}
            aria-label={`${isOpen ? "Collapse" : "Expand"} ${m.name} details`}
            className="fy-focus inline-grid size-7 place-items-center rounded-md text-[var(--fy-muted-fg)] hover:bg-[var(--fy-soft)] hover:text-[var(--fy-fg)]"
          >
            <ChevronDown className={`size-4 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
          </button>
        </td>
      </tr>

      {isOpen ? (
        <tr className="bg-[var(--fy-muted)]/35">
          <td colSpan={10} className="px-4 py-4 sm:px-6">
            <div className="space-y-4">
              {/* 4-pillar score breakdown & explanation */}
              <div className="grid gap-4 rounded-xl border border-[var(--fy-border)] bg-[var(--fy-card)] p-4 lg:grid-cols-[260px_1fr]">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
                  <PillarBar label="Weighted impact" value={m.rank.impactScore} max={RANK_MAX_POINTS.impact} />
                  <PillarBar label="Cycle speed" value={m.rank.speedScore} max={RANK_MAX_POINTS.speed} />
                  <PillarBar label="On-time delivery" value={m.rank.onTimeScore} max={RANK_MAX_POINTS.onTime} />
                  <PillarBar label="First-time-right" value={m.rank.qualityScore} max={RANK_MAX_POINTS.quality} />
                </div>
                <div className="space-y-2 text-[13px]">
                  <p className="font-medium text-[var(--fy-fg)]">{m.rank.summary}</p>
                  {m.rank.reasons.map((r) => (
                    <p key={r} className="flex items-start gap-2 text-[var(--fy-muted-fg)]">
                      <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>{r}</span>
                    </p>
                  ))}
                  {m.rank.cautions.map((c) => (
                    <p key={c} className="flex items-start gap-2 text-[var(--fy-faint)]">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>{c}</span>
                    </p>
                  ))}
                  <p className="pt-1 text-[12px] text-[var(--fy-faint)]">
                    Avg cycle time: {formatDurationMs(m.rank.avgCycleMs)} · Confidence: {m.rank.confidence} · Leave taken: {m.weekdayLeaveDays + m.weekendLeaveDays}d
                  </p>
                </div>
              </div>

              {/* Tabs: Daily work logs / Assigned issues */}
              <div className="flex items-center gap-1 border-b border-[var(--fy-border)]">
                <button
                  type="button"
                  onClick={() => onTab("daily")}
                  className={`border-b-2 px-3 py-2 text-[13px] font-medium transition-colors ${
                    tab === "daily"
                      ? "border-[var(--fy-600)] text-[var(--fy-fg)]"
                      : "border-transparent text-[var(--fy-muted-fg)] hover:text-[var(--fy-fg)]"
                  }`}
                >
                  Daily work logs ({loggedEntries.length})
                </button>
                <button
                  type="button"
                  onClick={() => onTab("issues")}
                  className={`border-b-2 px-3 py-2 text-[13px] font-medium transition-colors ${
                    tab === "issues"
                      ? "border-[var(--fy-600)] text-[var(--fy-fg)]"
                      : "border-transparent text-[var(--fy-muted-fg)] hover:text-[var(--fy-fg)]"
                  }`}
                >
                  Issues ({m.issues.length})
                </button>
              </div>

              {tab === "daily" ? (
                <div className="max-h-[360px] overflow-y-auto rounded-lg border border-[var(--fy-border)] bg-[var(--fy-card)]">
                  <table className="w-full border-collapse text-[12.5px]">
                    <thead className="sticky top-0 bg-[var(--fy-muted)]">
                      <tr className="border-b border-[var(--fy-border)]">
                        <th className="px-3 py-2 text-left font-semibold text-[var(--fy-faint)]">Date</th>
                        <th className="px-3 py-2 text-left font-semibold text-[var(--fy-faint)]">Day</th>
                        <th className="px-3 py-2 text-left font-semibold text-[var(--fy-faint)]">Status</th>
                        <th className="px-3 py-2 text-left font-semibold text-[var(--fy-faint)]">Daily work update / note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--fy-border)]">
                      {loggedEntries.map((d) => (
                        <tr key={d.date}>
                          <td className="whitespace-nowrap px-3 py-2 font-mono text-[12px] text-[var(--fy-muted-fg)]">{d.date}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-[var(--fy-muted-fg)]">{d.weekdayShort}</td>
                          <td className="whitespace-nowrap px-3 py-2">
                            <span className={`inline-flex rounded px-2 py-0.5 text-[11px] font-semibold ${statusPillCls(d.effectiveStatus)}`}>
                              {dayStatusLabel(d.effectiveStatus)}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-[var(--fy-fg)]">
                            {d.content ? (
                              <span className="whitespace-pre-wrap">{d.content}</span>
                            ) : (
                              <span className="italic text-[var(--fy-faint)]">
                                {d.effectiveStatus === "missed"
                                  ? "No update submitted"
                                  : "—"}
                              </span>
                            )}
                            {d.blockers ? (
                              <p className="mt-1 text-[11.5px] text-[var(--fy-faint)]">Blockers: {d.blockers}</p>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : m.issues.length === 0 ? (
                <p className="rounded-lg border border-[var(--fy-border)] bg-[var(--fy-card)] p-4 text-[13px] text-[var(--fy-faint)]">
                  No assigned issues in {m.teamName}.
                </p>
              ) : (
                <div className="max-h-[320px] overflow-y-auto rounded-lg border border-[var(--fy-border)] bg-[var(--fy-card)]">
                  <table className="w-full border-collapse text-[12.5px]">
                    <thead className="sticky top-0 bg-[var(--fy-muted)]">
                      <tr className="border-b border-[var(--fy-border)]">
                        <th className="px-3 py-2 text-left font-semibold text-[var(--fy-faint)]">Key</th>
                        <th className="px-3 py-2 text-left font-semibold text-[var(--fy-faint)]">Title</th>
                        <th className="px-3 py-2 text-left font-semibold text-[var(--fy-faint)]">Status</th>
                        <th className="px-3 py-2 text-left font-semibold text-[var(--fy-faint)]">Priority</th>
                        <th className="px-3 py-2 text-left font-semibold text-[var(--fy-faint)]">Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--fy-border)]">
                      {m.issues.map((iss) => (
                        <tr key={iss.identifier}>
                          <td className="whitespace-nowrap px-3 py-2 font-mono text-[12px]">
                            <FastLink href={`/issue/${iss.identifier}`} className="text-[var(--fy-text)] hover:underline">
                              {iss.identifier}
                            </FastLink>
                          </td>
                          <td className="px-3 py-2">{iss.title}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-[var(--fy-muted-fg)]">
                            {STATUS_LABEL[iss.status as Status] ?? iss.status}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-[var(--fy-muted-fg)]">
                            {PRIORITY_LABEL[iss.priority] ?? "—"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 font-mono text-[12px] text-[var(--fy-faint)]">
                            {iss.dueDate ?? "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}
