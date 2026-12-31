"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Crown,
  FileSpreadsheet,
  FileText,
  HelpCircle,
} from "lucide-react";
import {
  formatDurationMs,
  RANK_MAX_POINTS,
  RANK_METHODOLOGY_ROWS,
  RANK_PERIODS,
  type PerformanceTier,
  type RankPeriod,
} from "@/lib/ranking";
import type { RankEntry, TeamRankBoard } from "@/lib/services/access";
import { FastLink } from "./fast-link";
import { cardV, E_OUT, PastelAvatar, viewV, ViewHead } from "./fernly";

const MEDAL = {
  1: {
    bg: "var(--rb-gold-bg)",
    ink: "var(--rb-gold-ink)",
    crown: "var(--rb-gold-crown)",
    height: "h-[188px] sm:h-[224px]",
    avatar: 82,
    delay: 0.12,
  },
  2: {
    bg: "var(--rb-silver-bg)",
    ink: "var(--rb-silver-ink)",
    crown: "var(--rb-silver-crown)",
    height: "h-[138px] sm:h-[164px]",
    avatar: 72,
    delay: 0.22,
  },
  3: {
    bg: "var(--rb-bronze-bg)",
    ink: "var(--rb-bronze-ink)",
    crown: "var(--rb-bronze-crown)",
    height: "h-[100px] sm:h-[122px]",
    avatar: 72,
    delay: 0.3,
  },
} as const;

function tierBadgeCls(tier: PerformanceTier): string {
  switch (tier) {
    case "Top Performer":
      return "bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/35 dark:text-amber-300";
    case "High Performer":
      return "bg-[var(--fy-soft)] text-[var(--fy-text)] ring-1 ring-[var(--fy-border)]";
    case "Consistent":
      return "bg-sky-500/12 text-sky-700 ring-1 ring-sky-500/30 dark:text-sky-300";
    case "Building":
      return "bg-[var(--fy-muted)] text-[var(--fy-muted-fg)] ring-1 ring-[var(--fy-border)]";
    default:
      return "bg-[var(--fy-muted)] text-[var(--fy-faint)]";
  }
}

function PillarBar({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[12px]">
        <span className="font-medium text-[var(--fy-muted-fg)]">{label}</span>
        <span className="font-semibold tabular-nums text-[var(--fy-fg)]">
          {value}
          <span className="font-normal text-[var(--fy-faint)]">/{max}</span>
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--fy-border)]">
        <div
          className="h-full rounded-full bg-[var(--fy-600)] transition-[width] duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function PodiumSlot({ entry, teamKey }: { entry: RankEntry; teamKey: string }) {
  const rank = entry.rank as 1 | 2 | 3;
  const m = MEDAL[rank];
  return (
    <div className="flex min-w-0 flex-col items-center">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: E_OUT, delay: m.delay }}
        className="flex w-full flex-col items-center text-center"
      >
        <FastLink
          href={`/team/${teamKey}?assignee=${entry.id}&view=list`}
          className="group relative inline-flex flex-col items-center rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--fy-600)]"
        >
          <span className="relative inline-flex">
            <PastelAvatar
              name={entry.name}
              src={entry.avatarUrl}
              size={m.avatar}
              ring="var(--fy-card)"
              className="shadow-[0_10px_24px_-12px_rgb(0_0_0/0.55)] transition-transform duration-300 group-hover:scale-[1.04]"
            />
            <span
              aria-hidden="true"
              className="absolute -bottom-1 -right-1 grid size-8 place-items-center rounded-full bg-[var(--rb-badge-bg)] shadow-[0_2px_8px_rgb(0_0_0/0.4)] ring-2 ring-[var(--fy-card)]"
            >
              <Crown className="size-4" style={{ color: m.crown }} strokeWidth={2.2} />
            </span>
          </span>
          <span className="mt-3 max-w-[116px] truncate text-[15px] font-semibold tracking-[-0.02em] text-[var(--fy-fg)] group-hover:text-[var(--fy-text)] sm:max-w-[158px] sm:text-[17px]">
            {entry.name}
          </span>
        </FastLink>
        <span className="mt-0.5 text-[14.5px] font-semibold text-[var(--fy-fg)] tabular-nums sm:text-[16px]">
          {entry.score.toLocaleString()}
          <span className="ml-0.5 text-[12px] font-normal text-[var(--fy-faint)]">/1000</span>
        </span>
        <span className={`mt-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${tierBadgeCls(entry.tier)}`}>
          {entry.tier}
        </span>
      </motion.div>

      <motion.div
        initial={{ scaleY: 0, opacity: 0.5 }}
        animate={{ scaleY: 1, opacity: 1 }}
        transition={{ duration: 0.7, ease: E_OUT, delay: m.delay }}
        style={{ background: m.bg }}
        className={`mt-3 flex w-full origin-bottom justify-center rounded-t-[16px] pt-3 sm:rounded-t-[18px] sm:pt-3.5 ${m.height}`}
      >
        <span className="text-[22px] font-bold leading-none tabular-nums sm:text-[26px]" style={{ color: m.ink }}>
          {rank}
        </span>
      </motion.div>
    </div>
  );
}

function MemberRow({
  entry,
  teamKey,
  expanded,
  onToggle,
}: {
  entry: RankEntry;
  teamKey: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  const medalColor =
    entry.completed > 0
      ? entry.rank === 1
        ? "var(--rb-gold-crown)"
        : entry.rank === 2
          ? "var(--rb-silver-crown)"
          : entry.rank === 3
            ? "var(--rb-bronze-crown)"
            : null
      : null;

  return (
    <>
      <tr className="transition-colors hover:bg-[var(--fy-muted)]/60">
        <td className="td font-semibold tabular-nums">
          {medalColor ? (
            <span className="inline-flex items-center gap-1.5">
              <Crown className="size-3.5" style={{ color: medalColor }} strokeWidth={2.2} />
              <span>#{entry.rank}</span>
            </span>
          ) : (
            <span className="text-[var(--fy-muted-fg)]">#{entry.rank}</span>
          )}
        </td>
        <td className="td">
          <div className="flex items-center gap-2.5">
            <FastLink href={`/team/${teamKey}?assignee=${entry.id}&view=list`} className="group inline-flex min-w-0 items-center gap-2.5">
              <PastelAvatar name={entry.name} src={entry.avatarUrl} size={32} />
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate font-medium text-[var(--fy-fg)] group-hover:text-[var(--fy-text)]">
                    {entry.name}
                  </span>
                  <span className={`hidden rounded-full px-2 py-0.5 text-[10.5px] font-semibold lg:inline-flex ${tierBadgeCls(entry.tier)}`}>
                    {entry.tier}
                  </span>
                </span>
                <span className="block truncate text-[12px] text-[var(--fy-faint)]">
                  {entry.completed > 0
                    ? `${entry.confidence} confidence · ${entry.weightedImpact.toFixed(1)} impact pts`
                    : "No completed issues in window"}
                </span>
              </span>
            </FastLink>
          </div>
        </td>
        <td className="td text-right font-medium tabular-nums">
          {entry.completed}
          {entry.urgentOrHigh > 0 ? (
            <span className="ml-1.5 hidden text-[11.5px] font-medium text-amber-600 xl:inline dark:text-amber-400">
              ({entry.urgentOrHigh} prio)
            </span>
          ) : null}
          {entry.open > 0 ? (
            <span className="ml-1.5 text-[12px] font-normal text-[var(--fy-faint)]">{entry.open} open</span>
          ) : null}
        </td>
        <td className="td hidden text-right text-[var(--fy-muted-fg)] tabular-nums sm:table-cell">
          {formatDurationMs(entry.avgCycleMs)}
        </td>
        <td className="td hidden text-right text-[var(--fy-muted-fg)] tabular-nums md:table-cell">
          {entry.onTimePct === null ? "—" : `${entry.onTimePct}%`}
        </td>
        <td className="td hidden text-right text-[var(--fy-muted-fg)] tabular-nums lg:table-cell">
          {entry.firstTimeRightPct === null ? "—" : `${entry.firstTimeRightPct}%`}
        </td>
        <td className="td text-right text-[14.5px] font-semibold tabular-nums">
          {entry.score.toLocaleString()}
        </td>
        <td className="td w-12 text-right">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            aria-label={`${expanded ? "Hide" : "Show"} score breakdown for ${entry.name}`}
            className="fy-focus inline-grid size-7 place-items-center rounded-md text-[var(--fy-muted-fg)] transition-colors hover:bg-[var(--fy-soft)] hover:text-[var(--fy-fg)]"
          >
            <ChevronDown className={`size-4 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} />
          </button>
        </td>
      </tr>

      {expanded ? (
        <tr className="bg-[var(--fy-muted)]/45">
          <td colSpan={8} className="px-4 py-4 sm:px-6">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,260px)_1fr]">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
                <PillarBar label="Weighted impact" value={entry.impactScore} max={RANK_MAX_POINTS.impact} />
                <PillarBar label="Cycle speed" value={entry.speedScore} max={RANK_MAX_POINTS.speed} />
                <PillarBar label="On-time delivery" value={entry.onTimeScore} max={RANK_MAX_POINTS.onTime} />
                <PillarBar label="First-time-right" value={entry.qualityScore} max={RANK_MAX_POINTS.quality} />
              </div>

              <div className="space-y-2.5 text-[13.5px]">
                <p className="font-medium text-[var(--fy-fg)]">{entry.summary}</p>
                {entry.reasons.length > 0 ? (
                  <ul className="space-y-1.5">
                    {entry.reasons.map((r) => (
                      <li key={r} className="flex items-start gap-2 text-[var(--fy-muted-fg)]">
                        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {entry.cautions.length > 0 ? (
                  <ul className="space-y-1.5">
                    {entry.cautions.map((c) => (
                      <li key={c} className="flex items-start gap-2 text-[var(--fy-faint)]">
                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}

export function RankBoard({
  boards,
  isAdmin,
  period,
}: {
  boards: TeamRankBoard[];
  isAdmin: boolean;
  period: RankPeriod;
}) {
  const [selected, setSelected] = useState<string>("all");
  const [showMethod, setShowMethod] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const visible = selected === "all" ? boards : boards.filter((b) => b.id === selected);

  const exportUrl = (format: "xlsx" | "pdf") => {
    const params = new URLSearchParams({ format, period });
    if (selected !== "all") params.set("teamId", selected);
    return `/api/admin/rank-board/export?${params.toString()}`;
  };

  return (
    <motion.div variants={viewV} initial="hidden" animate="show" className="rb-board">
      <ViewHead
        title="Rank board"
        sub={
          boards.length === 0
            ? "Composite performance rankings for your teams will appear here."
            : "Weighted 0–1000 score balancing impact, cycle speed, on-time reliability, and first-time-right quality."
        }
        id="tm-h-rank-board"
      >
        <button
          type="button"
          onClick={() => setShowMethod((v) => !v)}
          aria-expanded={showMethod}
          className="btn fy-ghost h-9 px-3 text-[13.5px]"
        >
          <HelpCircle className="size-4" />
          How it’s scored
        </button>

        {isAdmin && boards.length > 0 ? (
          <>
            <a href={exportUrl("xlsx")} download className="btn fy-ghost h-9 px-3 text-[13.5px]">
              <FileSpreadsheet className="size-4" />
              Excel
            </a>
            <a href={exportUrl("pdf")} download className="btn btn-primary h-9 px-3.5 text-[13.5px]">
              <FileText className="size-4" />
              PDF
            </a>
          </>
        ) : null}
      </ViewHead>

      <AnimatePresence initial={false}>
        {showMethod ? (
          <motion.section
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: E_OUT }}
            className="mb-4 overflow-hidden"
          >
            <div className="panel overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--fy-border)] px-5 py-3">
                <h2 className="text-[14.5px] font-semibold">Scoring algorithm &amp; anti-gaming rules</h2>
                <span className="text-[12px] text-[var(--fy-faint)]">40% Impact · 20% Speed · 20% On-Time · 20% Quality</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--fy-border)] bg-[var(--fy-muted)]/60">
                      <th className="th w-44">Factor</th>
                      <th className="th w-32">Weight</th>
                      <th className="th">Formula / rule</th>
                      <th className="th">Why it matters</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--fy-border)] text-[13px]">
                    {RANK_METHODOLOGY_ROWS.map((row) => (
                      <tr key={row.factor}>
                        <td className="px-4 py-2.5 font-semibold text-[var(--fy-fg)]">{row.factor}</td>
                        <td className="px-4 py-2.5 font-medium text-[var(--fy-text)]">{row.weight}</td>
                        <td className="px-4 py-2.5 text-[var(--fy-muted-fg)]">{row.rule}</td>
                        <td className="px-4 py-2.5 text-[var(--fy-faint)]">{row.purpose}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.section>
        ) : null}
      </AnimatePresence>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Time window" className="inline-flex items-center gap-1 rounded-lg bg-[var(--fy-card)] p-1 shadow-[inset_0_0_0_1px_var(--fy-border)]">
          {RANK_PERIODS.map((p) => {
            const on = period === p.value;
            return (
              <FastLink
                key={p.value}
                href={p.value === "all" ? "/rank-board" : `/rank-board?period=${p.value}`}
                role="tab"
                aria-selected={on}
                className={`fy-focus rounded-md px-3 py-1 text-[13px] font-medium transition-colors ${
                  on
                    ? "bg-[var(--fy-fg)] text-[var(--fy-card)]"
                    : "text-[var(--fy-muted-fg)] hover:text-[var(--fy-fg)]"
                }`}
              >
                {p.label}
              </FastLink>
            );
          })}
        </div>

        {boards.length > 1 ? (
          <div role="tablist" aria-label="Filter teams" className="flex flex-wrap gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={selected === "all"}
              onClick={() => setSelected("all")}
              className={`fy-focus inline-flex h-8 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
                selected === "all"
                  ? "bg-[var(--fy-fg)] text-[var(--fy-card)]"
                  : "bg-[var(--fy-card)] text-[var(--fy-muted-fg)] shadow-[inset_0_0_0_1px_var(--fy-border)] hover:text-[var(--fy-fg)]"
              }`}
            >
              All teams
              <span className="text-[11.5px] opacity-75 tabular-nums">{boards.length}</span>
            </button>
            {boards.map((b) => {
              const on = selected === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setSelected(b.id)}
                  className={`fy-focus inline-flex h-8 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
                    on
                      ? "bg-[var(--fy-fg)] text-[var(--fy-card)]"
                      : "bg-[var(--fy-card)] text-[var(--fy-muted-fg)] shadow-[inset_0_0_0_1px_var(--fy-border)] hover:text-[var(--fy-fg)]"
                  }`}
                >
                  <span aria-hidden="true" style={{ backgroundColor: b.color }} className="size-2 rounded-full" />
                  {b.name}
                  <span className="text-[11.5px] opacity-75 tabular-nums">{b.entries.length}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {boards.length === 0 ? (
        <motion.div variants={cardV} className="panel p-8 text-center">
          <p className="text-[15px] text-[var(--fy-muted-fg)]">
            {isAdmin
              ? "No active teams yet. Create a team in the admin console to start tracking rankings."
              : "You are not in a team yet. Ask your admin to add you to one."}
          </p>
        </motion.div>
      ) : (
        <div className="space-y-5">
          {visible.map((team) => {
            const top = team.entries.filter((e) => e.completed > 0).slice(0, 3);
            const podium =
              top.length === 1
                ? [top[0]]
                : top.length === 2
                  ? [top[1], top[0]]
                  : [top[1], top[0], top[2]];
            const gridCls =
              top.length === 1
                ? "max-w-[190px] grid-cols-1"
                : top.length === 2
                  ? "max-w-[390px] grid-cols-2"
                  : "max-w-[560px] grid-cols-3";
            const leader = top[0];

            return (
              <motion.section key={team.id} variants={cardV} className="panel overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--fy-border)] px-5 py-4">
                  <div className="flex items-center gap-2.5">
                    <span aria-hidden="true" style={{ backgroundColor: team.color }} className="size-2.5 rounded-full" />
                    <h2 className="text-[17px] font-semibold tracking-[-0.02em]">{team.name}</h2>
                    <span className="chip">{team.key}</span>
                  </div>
                  <div className="flex items-center gap-3 text-[13px] text-[var(--fy-muted-fg)]">
                    <span className="tabular-nums">
                      {team.totalCompleted} {team.totalCompleted === 1 ? "issue" : "issues"} completed
                    </span>
                    <FastLink
                      href={`/team/${team.key}`}
                      className="fy-focus inline-flex items-center gap-1 font-medium text-[var(--fy-text)] hover:underline hover:underline-offset-4"
                    >
                      Open board
                      <ArrowUpRight className="size-3.5" />
                    </FastLink>
                  </div>
                </div>

                {team.entries.length === 0 ? (
                  <p className="p-8 text-center text-[14.5px] text-[var(--fy-muted-fg)]">
                    No active members have been added to {team.name} yet.
                  </p>
                ) : (
                  <>
                    {top.length > 0 ? (
                      <div className="border-b border-[var(--fy-border)] bg-[var(--fy-card)] px-4 pt-9 sm:px-8 sm:pt-11">
                        <div className={`mx-auto grid items-end gap-3 sm:gap-5 ${gridCls}`}>
                          {podium.map((entry) => (
                            <PodiumSlot key={entry.id} entry={entry} teamKey={team.key} />
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="border-b border-[var(--fy-border)] px-5 py-6 text-center text-[14px] text-[var(--fy-muted-fg)]">
                        No issues completed in this period yet. Rankings activate as soon as a ticket is marked Done.
                      </p>
                    )}

                    {leader ? (
                      <div className="flex flex-wrap items-start gap-2.5 border-b border-[var(--fy-border)] bg-amber-500/5 px-5 py-3 text-[13px]">
                        <Crown className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" strokeWidth={2.2} />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="font-medium text-[var(--fy-fg)]">
                            Why {leader.name} leads: <span className="font-normal text-[var(--fy-muted-fg)]">{leader.summary}</span>
                          </p>
                          {leader.reasons.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {leader.reasons.slice(0, 3).map((reason) => (
                                <span key={reason} className="rounded-md bg-[var(--fy-card)] px-2 py-0.5 text-[11.5px] text-[var(--fy-muted-fg)] ring-1 ring-[var(--fy-border)]">
                                  {reason}
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ) : null}

                    {/* Full ranked breakdown */}
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[460px] border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--fy-border)] bg-[var(--fy-muted)]/60">
                            <th className="th w-16">Rank</th>
                            <th className="th">Member</th>
                            <th className="th text-right">Done</th>
                            <th className="th hidden text-right sm:table-cell">Avg cycle</th>
                            <th className="th hidden text-right md:table-cell">On-time</th>
                            <th className="th hidden text-right lg:table-cell">Clean fix</th>
                            <th className="th text-right">Score</th>
                            <th className="th w-12 text-right">Why</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--fy-border)]">
                          {team.entries.map((entry) => {
                            const rowKey = `${team.id}:${entry.id}`;
                            return (
                              <MemberRow
                                key={rowKey}
                                entry={entry}
                                teamKey={team.key}
                                expanded={!!expanded[rowKey]}
                                onToggle={() =>
                                  setExpanded((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }))
                                }
                              />
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <p className="border-t border-[var(--fy-border)] bg-[var(--fy-muted)]/40 px-5 py-2.5 text-[12.5px] text-[var(--fy-faint)]">
                      Score (/1000) = Impact (400) + Cycle Speed (200) + On-Time Reliability (200) + First-Time-Right Quality (200), Bayesian-smoothed for small samples. Expand any row to see why.
                    </p>
                  </>
                )}
              </motion.section>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
