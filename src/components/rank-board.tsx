"use client";
import { useState } from "react";
import { motion } from "motion/react";
import { ArrowUpRight, Crown } from "lucide-react";
import type { RankEntry, TeamRankBoard } from "@/lib/services/access";
import { FastLink } from "./fast-link";
import { cardV, E_OUT, PastelAvatar, viewV, ViewHead } from "./fernly";

function formatDuration(ms: number | null): string {
  if (ms === null) return "—";
  if (ms < 60_000) return "<1m";
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)}m`;
  if (ms < 86_400_000) {
    const h = ms / 3_600_000;
    return `${h < 10 ? h.toFixed(1).replace(/\.0$/, "") : Math.round(h)}h`;
  }
  const d = ms / 86_400_000;
  return `${d.toFixed(1).replace(/\.0$/, "")}d`;
}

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
        <span className="mt-0.5 text-[14.5px] font-medium text-[var(--fy-muted-fg)] tabular-nums sm:text-[16px]">
          {entry.score.toLocaleString()}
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

export function RankBoard({ boards, isAdmin }: { boards: TeamRankBoard[]; isAdmin: boolean }) {
  const [selected, setSelected] = useState<string>("all");
  const visible = selected === "all" ? boards : boards.filter((b) => b.id === selected);

  return (
    <motion.div variants={viewV} initial="hidden" animate="show" className="rb-board">
      <ViewHead
        title="Rank board"
        sub={
          boards.length === 0
            ? "Completed ticket rankings for your teams will appear here."
            : boards.length === 1
              ? `Rankings for ${boards[0].name} based on completed issues and close time.`
              : "Ranked by issues completed and average time to close tickets in each team."
        }
        id="tm-h-rank-board"
      />

      {boards.length > 1 ? (
        <div role="tablist" aria-label="Filter teams" className="mb-4 flex flex-wrap gap-2">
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
            const top = team.entries.slice(0, 3);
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
            const totalCompleted = team.entries.reduce((acc, e) => acc + e.completed, 0);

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
                      {totalCompleted} {totalCompleted === 1 ? "issue" : "issues"} completed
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
                    {/* Top 3 podium matching reference layout: 2 - 1 - 3 */}
                    <div className="border-b border-[var(--fy-border)] bg-[var(--fy-card)] px-4 pt-9 sm:px-8 sm:pt-11">
                      <div className={`mx-auto grid items-end gap-3 sm:gap-5 ${gridCls}`}>
                        {podium.map((entry) => (
                          <PodiumSlot key={entry.id} entry={entry} teamKey={team.key} />
                        ))}
                      </div>
                    </div>

                    {/* Full ranked breakdown */}
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[440px] border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--fy-border)] bg-[var(--fy-muted)]/60">
                            <th className="th w-16">Rank</th>
                            <th className="th">Member</th>
                            <th className="th text-right">Completed</th>
                            <th className="th hidden text-right sm:table-cell">Avg close time</th>
                            <th className="th hidden text-right md:table-cell">Speed bonus</th>
                            <th className="th text-right">Score</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--fy-border)]">
                          {team.entries.map((entry) => {
                            const medalColor =
                              entry.rank === 1
                                ? "var(--rb-gold-crown)"
                                : entry.rank === 2
                                  ? "var(--rb-silver-crown)"
                                  : entry.rank === 3
                                    ? "var(--rb-bronze-crown)"
                                    : null;
                            return (
                              <tr key={entry.id} className="transition-colors hover:bg-[var(--fy-muted)]/60">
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
                                  <FastLink
                                    href={`/team/${team.key}?assignee=${entry.id}&view=list`}
                                    className="group inline-flex items-center gap-2.5"
                                  >
                                    <PastelAvatar name={entry.name} src={entry.avatarUrl} size={30} />
                                    <span className="min-w-0">
                                      <span className="block truncate font-medium text-[var(--fy-fg)] group-hover:text-[var(--fy-text)]">
                                        {entry.name}
                                      </span>
                                      <span className="block truncate text-[12px] text-[var(--fy-faint)] sm:hidden">
                                        Avg {formatDuration(entry.avgCompletionMs)} · +{entry.speedBonus} speed
                                      </span>
                                    </span>
                                  </FastLink>
                                </td>
                                <td className="td text-right font-medium tabular-nums">
                                  {entry.completed}
                                  {entry.open > 0 ? (
                                    <span className="ml-1.5 text-[12px] font-normal text-[var(--fy-faint)]">({entry.open} open)</span>
                                  ) : null}
                                </td>
                                <td className="td hidden text-right text-[var(--fy-muted-fg)] tabular-nums sm:table-cell">
                                  {formatDuration(entry.avgCompletionMs)}
                                </td>
                                <td className="td hidden text-right text-[var(--fy-text)] tabular-nums md:table-cell">
                                  {entry.speedBonus > 0 ? `+${entry.speedBonus}` : "0"}
                                </td>
                                <td className="td text-right text-[14.5px] font-semibold tabular-nums">
                                  {entry.score.toLocaleString()}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <p className="border-t border-[var(--fy-border)] bg-[var(--fy-muted)]/40 px-5 py-2.5 text-[12.5px] text-[var(--fy-faint)]">
                      Score = 100 pts per completed issue + speed bonus per ticket (≤4h: +50 · ≤24h: +35 · ≤3d: +20 · ≤7d: +10). Ties break by fastest average close time.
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
