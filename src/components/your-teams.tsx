"use client";
import { useState } from "react";
import { motion } from "motion/react";
import { ArrowUpRight } from "lucide-react";
import type { YourTeam } from "@/lib/services/access";
import { resolveAvatar } from "@/lib/theme";
import { FastLink } from "./fast-link";
import { cardV, viewV, ViewHead } from "./fernly";
import { LanyardTeam, type LanyardMember } from "./ui/lanyard-team";

function toLanyardMembers(team: YourTeam): LanyardMember[] {
  return team.members.map((m) => {
    const total = m.open + m.done;
    const skills = [
      `Since ${new Date(m.createdAt).getFullYear()}`,
      m.open > 0 ? `${m.open} open` : m.done > 0 ? `${m.done} done` : team.key,
    ];
    return {
      id: `${team.id}:${m.id}`,
      name: m.name,
      role: m.role === "admin" ? "Admin" : "Member",
      isAdmin: m.role === "admin",
      avatar: resolveAvatar(m.name, m.avatarUrl) ?? undefined,
      accent: team.color,
      location: `@${m.username}`,
      bio:
        total > 0
          ? `Handling ${m.open} open and ${m.done} completed ${total === 1 ? "issue" : "issues"} in ${team.name}.`
          : `Part of ${team.name}. No issues assigned in this team yet.`,
      skills,
      links: [
        { label: "Email", href: `mailto:${m.email}` },
        { label: "Issues", href: `/team/${team.key}?assignee=${m.id}&view=list` },
      ],
    };
  });
}

export function YourTeams({ teams, isAdmin }: { teams: YourTeam[]; isAdmin: boolean }) {
  const [selected, setSelected] = useState<string>("all");
  const visible = selected === "all" ? teams : teams.filter((t) => t.id === selected);

  return (
    <motion.div variants={viewV} initial="hidden" animate="show">
      <ViewHead
        title="Your teams"
        sub={
          teams.length === 0
            ? "Teams you belong to will appear here."
            : teams.length === 1
              ? `Meet the people in ${teams[0].name}.`
              : `${teams.length} teams across your workspace. Drag a badge to swing it or click to flip it.`
        }
        id="tm-h-teams"
      />

      {teams.length > 1 ? (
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
            <span className="text-[11.5px] opacity-75 tabular-nums">{teams.length}</span>
          </button>
          {teams.map((t) => {
            const on = selected === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setSelected(t.id)}
                className={`fy-focus inline-flex h-8 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
                  on
                    ? "bg-[var(--fy-fg)] text-[var(--fy-card)]"
                    : "bg-[var(--fy-card)] text-[var(--fy-muted-fg)] shadow-[inset_0_0_0_1px_var(--fy-border)] hover:text-[var(--fy-fg)]"
                }`}
              >
                <span aria-hidden="true" style={{ backgroundColor: t.color }} className="size-2 rounded-full" />
                {t.name}
                <span className="text-[11.5px] opacity-75 tabular-nums">{t.members.length}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {teams.length === 0 ? (
        <motion.div variants={cardV} className="panel p-8 text-center">
          <p className="text-[15px] text-[var(--fy-muted-fg)]">
            {isAdmin
              ? "No active teams yet. Create a team in the admin console to see members here."
              : "You are not in a team yet. Ask your admin to add you to one."}
          </p>
        </motion.div>
      ) : (
        <div className="space-y-8 divide-y divide-[var(--fy-border)]">
          {visible.map((team) => {
            const count = team.members.length;
            if (count === 0) {
              return (
                <motion.section key={team.id} variants={cardV} className="flex flex-col items-center gap-3 py-10 text-center">
                  <span aria-hidden="true" style={{ backgroundColor: team.color }} className="size-3 rounded-full" />
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[var(--fy-faint)]">{team.key}</p>
                    <h2 className="mt-1 text-[22px] font-semibold tracking-tight">{team.name}</h2>
                    <p className="mt-1.5 text-[14px] text-[var(--fy-muted-fg)]">
                      No active members have been added to this team yet.
                    </p>
                  </div>
                  <FastLink
                    href={`/team/${team.key}`}
                    className="fy-primary fy-focus mt-1 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-[13.5px] font-medium shadow-sm transition-transform hover:-translate-y-px"
                  >
                    Open {team.name}
                    <ArrowUpRight className="h-4 w-4" />
                  </FastLink>
                </motion.section>
              );
            }

            return (
              <motion.div key={team.id} variants={cardV} className="pt-4 first:pt-0">
                <LanyardTeam
                  members={toLanyardMembers(team)}
                  event={team.key}
                  eyebrow={`${team.key} · ${count} ${count === 1 ? "member" : "members"}`}
                  title={team.name}
                  description={
                    count === 1
                      ? "Drag the badge to swing it, or click to flip it."
                      : "Drag a badge and let go, brush past it, or click to flip it for the bio."
                  }
                />
                <div className="mt-2 flex justify-center">
                  <FastLink
                    href={`/team/${team.key}`}
                    className="fy-primary fy-focus inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-[13.5px] font-medium shadow-sm transition-transform hover:-translate-y-px"
                  >
                    Open {team.name}
                    <ArrowUpRight className="h-4 w-4" />
                  </FastLink>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
