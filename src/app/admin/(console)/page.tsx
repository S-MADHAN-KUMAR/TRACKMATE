import { FastLink } from "@/components/fast-link";
import { ArrowUpRight, FileSpreadsheet, FileText } from "lucide-react";
import { ResetRequests } from "@/components/admin";
import { Dot } from "@/components/icons";
import { overview } from "@/lib/services/admin";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Admin" };

export default async function AdminHome() {
  const o = await overview(await requireAdmin());
  const stats: { label: string; n: number; hero?: boolean; bad?: boolean; href: string }[] = [
    { label: "Open issues", n: o.open, hero: true, href: "/" },
    { label: "Unassigned", n: o.unassigned, href: "/" },
    { label: "Overdue", n: o.overdue, bad: o.overdue > 0, href: "/" },
    { label: "Active people", n: o.people, href: "/admin/users" },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[26px] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-[30px]">Overview</h1>
        <p className="mt-1 text-[14.5px] text-[var(--fy-muted-fg)]">Workspace health, reset requests and team activity.</p>
      </div>

      <ResetRequests requests={o.requests} />

      <dl className="grid grid-cols-2 gap-3 sm:gap-3.5 lg:grid-cols-4">
        {stats.map((s) => (
          <div
            key={s.label}
            className={`relative flex min-h-[126px] flex-col rounded-xl p-4 shadow-[0_0_0_1px_var(--fy-border),var(--fy-shadow)] sm:p-5 ${
              s.hero ? "fy-hero" : "bg-[var(--fy-card)]"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <dt className="text-[14.5px] font-medium tracking-[-0.015em] sm:text-[15.5px]">{s.label}</dt>
              <FastLink
                href={s.href}
                aria-label={`Open ${s.label}`}
                className={`fy-focus grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-transform hover:rotate-45 ${
                  s.hero
                    ? "bg-white text-[var(--fy-950)]"
                    : "shadow-[inset_0_0_0_1px_var(--fy-border)]"
                }`}
              >
                <ArrowUpRight className="h-4 w-4" />
              </FastLink>
            </div>
            <dd className={`mt-auto pt-2.5 text-[36px] font-semibold leading-none tracking-[-0.04em] sm:text-[42px] ${s.bad ? "text-[var(--fy-rose)]" : ""}`}>
              {s.n}
            </dd>
          </div>
        ))}
      </dl>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em]">Top performers &amp; performance reports</h2>
          <div className="flex items-center gap-3">
            <FastLink href="/admin/team-performance" className="fy-focus inline-flex items-center gap-1 text-[13.5px] font-medium text-[var(--fy-text)] hover:underline hover:underline-offset-4">
              Team performance
              <ArrowUpRight className="h-3.5 w-3.5" />
            </FastLink>
            <FastLink href="/rank-board" className="fy-focus inline-flex items-center gap-1 text-[13.5px] font-medium text-[var(--fy-text)] hover:underline hover:underline-offset-4">
              Open rank board
              <ArrowUpRight className="h-3.5 w-3.5" />
            </FastLink>
          </div>
        </div>
        <div className="panel flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="min-w-0">
            <p className="text-[14.5px] font-semibold">Export performance rankings</p>
            <p className="text-[13px] text-[var(--fy-muted-fg)]">
              Download all teams’ top performers, 4-pillar score breakdowns, and written reasons explaining each rank.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a href="/api/admin/rank-board/export?format=xlsx&period=all" download className="btn fy-ghost h-9 px-3 text-[13.5px]">
              <FileSpreadsheet className="h-4 w-4" />
              Export Excel
            </a>
            <a href="/api/admin/rank-board/export?format=pdf&period=all" download className="btn btn-primary h-9 px-3.5 text-[13.5px]">
              <FileText className="h-4 w-4" />
              Export PDF
            </a>
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-[16px] font-semibold tracking-[-0.015em]">Teams</h2>
        {o.teams.length ? (
          <ul className="panel divide-y divide-[var(--fy-border)] overflow-hidden">
            {o.teams.map((t) => (
              <li key={t.id}>
                <FastLink href={`/team/${t.key}`} className="flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-[var(--fy-muted)]">
                  <Dot color={t.color} size={11} />
                  <span className="flex-1 text-[14.5px] font-semibold">{t.name}</span>
                  <span className="text-[13.5px] text-[var(--fy-muted-fg)]">{t.memberIds.length} {t.memberIds.length === 1 ? "member" : "members"}</span>
                  <span className="rounded-md bg-[var(--fy-soft)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--fy-text)] tabular-nums">{t.open} open</span>
                </FastLink>
              </li>
            ))}
          </ul>
        ) : (
          <div className="panel p-5 text-[14.5px] text-[var(--fy-muted-fg)]">
            No teams yet. <FastLink href="/admin/teams" className="font-semibold text-[var(--fy-text)] underline underline-offset-4">Create your first team</FastLink>, then add people to it.
          </div>
        )}
      </section>
    </div>
  );
}
