"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpRight,
  ChevronUp,
  FolderKanban,
  Pause,
  Play,
  Plus,
  Square,
  CalendarClock,
} from "lucide-react";
import { saveProject } from "@/app/actions";
import { PRIORITY_LABEL, PROJECT_STATUSES, PROJECT_STATUS_LABEL, type ProjectStatus } from "@/lib/constants";
import type { DashboardBar, DashboardMember, DashboardNextIssue } from "@/lib/services/dashboard";
import type { listProjects } from "@/lib/services/projects";
import { FastLink } from "./fast-link";
import { Card, CardTitle, ChipBtn, CountUp, E_INOUT, E_OUT, E_P4, Magnetic, PastelAvatar, rowV, useCountUp, viewV, ViewHead } from "./fernly";
import { useNewIssue } from "./shell";
import { useAct, useToast } from "./toast";
import { Dialog, Field, Form } from "./ui";

type ProjectItem = Awaited<ReturnType<typeof listProjects>>[number];
type TeamLite = { id: string; key: string; name: string };

const hms = (s: number) =>
  [s / 3600, (s % 3600) / 60, s % 60].map((v) => String(Math.floor(v)).padStart(2, "0")).join(":");

const TIMER_KEY = "tm_focus_timer";

export function DashboardClient({
  stats,
  bars,
  nextIssue,
  projects,
  teamMembers,
  teams,
  isAdmin,
}: {
  stats: { total: number; done: number; running: number; pending: number; overdue: number; recent: number };
  bars: DashboardBar[];
  nextIssue: DashboardNextIssue | null;
  projects: ProjectItem[];
  teamMembers: DashboardMember[];
  teams: TeamLite[];
  isAdmin: boolean;
}) {
  const newIssue = useNewIssue();
  const router = useRouter();
  const toast = useToast();
  const act = useAct();
  const [addingProject, setAddingProject] = useState(false);

  // Local focus stopwatch (persisted in localStorage)
  const [tracker, setTracker] = useState<{ acc: number; since: number | null }>({ acc: 0, since: null });
  const [now, setNow] = useState(() => Date.now());
  const hydrated = useRef(false);

  useEffect(() => {
    if (hydrated.current) return;
    hydrated.current = true;
    try {
      const raw = localStorage.getItem(TIMER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { acc?: number; since?: number | null };
        if (typeof parsed.acc === "number") {
          setTracker({ acc: parsed.acc, since: typeof parsed.since === "number" ? parsed.since : null });
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    try {
      localStorage.setItem(TIMER_KEY, JSON.stringify(tracker));
    } catch {}
  }, [tracker]);

  useEffect(() => {
    if (tracker.since === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [tracker.since]);

  const elapsed = Math.floor(tracker.acc + (tracker.since !== null ? Math.max(0, now - tracker.since) / 1000 : 0));
  const running = tracker.since !== null;

  const onTracker = (action: "toggle" | "stop") => {
    const t = Date.now();
    setNow(t);
    if (action === "toggle") {
      setTracker((s) =>
        s.since !== null
          ? { acc: s.acc + (t - s.since) / 1000, since: null }
          : { acc: s.acc, since: t },
      );
      return;
    }
    toast(elapsed ? `Focus session logged: ${hms(elapsed)}` : "Timer is already at zero");
    setTracker({ acc: 0, since: null });
  };

  const digits = hms(elapsed).replace(/:/g, "").split("").map(Number);
  const pillCls = {
    done: "text-[var(--fy-text)] bg-[var(--fy-soft)]",
    prog: "text-[var(--fy-amber)] bg-[var(--fy-amber-bg)]",
    pend: "text-[var(--fy-rose)] bg-[var(--fy-rose-bg)]",
  };
  const pillTxt = { done: "Completed", prog: "In Progress", pend: "Pending" };

  return (
    <motion.div variants={viewV} initial="hidden" animate="show" className="lg:flex lg:min-h-full lg:flex-col">
      <ViewHead
        title="Dashboard"
        sub="Everything your team is shipping, in one calm place."
        id="tm-h-dashboard"
      >
        <Magnetic className="fy-primary" onClick={() => newIssue()}>
          <Plus className="h-[18px] w-[18px]" />
          New Issue
        </Magnetic>
        {isAdmin ? (
          <Magnetic
            className="fy-ghost"
            onClick={() => (teams.length ? setAddingProject(true) : router.push("/admin/teams"))}
          >
            <FolderKanban className="h-[18px] w-[18px]" />
            {teams.length ? "Add Project" : "Set up Team"}
          </Magnetic>
        ) : null}
      </ViewHead>

      <div className="fy-grid">
        <StatCard
          area="s1"
          hero
          title="Total Issues"
          value={stats.total}
          trend={stats.recent > 0 ? stats.recent : undefined}
          note={stats.recent > 0 ? "Active this week" : "Across your teams"}
          href={teams[0] ? `/team/${teams[0].key}` : "/my-issues"}
        />
        <StatCard
          area="s2"
          title="Completed"
          value={stats.done}
          note={stats.total ? `${Math.round((stats.done / stats.total) * 100)}% of total` : "Nothing closed yet"}
          href={teams[0] ? `/team/${teams[0].key}?view=list` : "/my-issues"}
        />
        <StatCard
          area="s3"
          title="In Progress"
          value={stats.running}
          note="Active & in review"
          href="/my-issues"
        />
        <StatCard
          area="s4"
          title="Pending"
          value={stats.pending}
          note={stats.overdue > 0 ? `${stats.overdue} overdue` : "Backlog & todo"}
          tone={stats.overdue > 0 ? "danger" : "default"}
          href="/my-issues"
        />

        <BarsCard bars={bars} />

        <Card area="re" className="flex flex-col" label="Next up">
          <CardTitle>Up Next</CardTitle>
          {nextIssue ? (
            <>
              <p className="mt-3.5 line-clamp-2 text-[18px] font-semibold leading-[1.25] tracking-[-0.02em] text-[var(--fy-text)] xl:text-[19px]">
                {nextIssue.title}
              </p>
              <p className="mb-4 mt-1.5 flex flex-wrap items-center gap-1.5 text-[13.5px] text-[var(--fy-muted-fg)]">
                <CalendarClock className="h-4 w-4 shrink-0" />
                <span>
                  {nextIssue.teamKey}-{nextIssue.number} · {PRIORITY_LABEL[nextIssue.priority]}
                  {nextIssue.dueDate ? ` · Due ${new Date(`${nextIssue.dueDate}T00:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" })}` : ""}
                </span>
              </p>
              <FastLink
                href={`/issue/${nextIssue.teamKey}-${nextIssue.number}`}
                className="fy-primary fy-focus mt-auto inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg text-[14px] font-medium"
              >
                Open Issue
                <ArrowUpRight className="h-4 w-4" />
              </FastLink>
            </>
          ) : (
            <>
              <p className="mt-3.5 text-[18px] font-semibold leading-[1.25] tracking-[-0.02em] text-[var(--fy-text)]">
                You’re all caught up
              </p>
              <p className="mb-4 mt-1.5 text-[13.5px] text-[var(--fy-muted-fg)]">
                No open issues right now. Create one to start tracking work.
              </p>
              <button
                type="button"
                onClick={() => newIssue()}
                className="fy-primary fy-focus mt-auto inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg text-[14px] font-medium"
              >
                <Plus className="h-4 w-4" />
                Create Issue
              </button>
            </>
          )}
        </Card>

        <div className="fy-side">
          <Card area="pr" className="fy-grow flex flex-col" label="Projects">
            <div className="flex items-center justify-between gap-3">
              <CardTitle>Projects</CardTitle>
              {isAdmin && teams.length ? (
                <ChipBtn icon={Plus} onClick={() => setAddingProject(true)}>New</ChipBtn>
              ) : null}
            </div>
            {projects.length ? (
              <ul className="fy-scroll mt-3.5 grid max-h-[248px] gap-3 overflow-y-auto overscroll-contain pr-1">
                {projects.slice(0, 6).map((p, i) => (
                  <motion.li key={p.id} custom={i} variants={rowV}>
                    <FastLink href={`/team/${p.teamKey}?project=${p.id}&view=list`} className="group -m-1 flex items-center gap-3 rounded-lg p-1 transition-colors hover:bg-[var(--fy-muted)]">
                      <span aria-hidden="true" className={`fy-pico fy-pico-${i % 6}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-medium leading-[1.3] group-hover:text-[var(--fy-text)]">{p.name}</span>
                        <span className="block truncate text-[12.5px] text-[var(--fy-faint)]">
                          {p.targetDate
                            ? `Target: ${new Date(`${p.targetDate}T00:00:00`).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" })}`
                            : `${p.done} of ${p.total} done`}
                        </span>
                      </span>
                    </FastLink>
                  </motion.li>
                ))}
              </ul>
            ) : (
              <p className="mt-3.5 text-[13.5px] text-[var(--fy-faint)]">
                {isAdmin
                  ? "No projects yet. Group related issues to track milestones here."
                  : "No projects yet. Your team’s milestones will show up here."}
              </p>
            )}
            {isAdmin ? (
              <FastLink href="/projects" className="mt-auto pt-3.5 text-[13.5px] font-semibold text-[var(--fy-text)] hover:underline hover:underline-offset-4">
                View all projects
              </FastLink>
            ) : null}
          </Card>

          <motion.section
            variants={{ hidden: { opacity: 0, y: 24 }, show: { opacity: 1, y: 0, transition: { duration: 0.65, ease: E_OUT } } }}
            style={{ gridArea: "tr" }}
            aria-label="Focus timer"
            className="fy-swirl flex min-h-[180px] flex-col rounded-xl p-4 shadow-[var(--fy-shadow)] sm:p-5"
          >
            <h2 className="text-[16px] font-semibold tracking-[-0.015em]">Focus Timer</h2>
            <p role="timer" aria-label={`Focus time ${hms(elapsed)}`} className="mt-auto flex justify-center pt-2.5 text-center text-[36px] font-semibold tracking-[-0.02em] xl:text-[38px]">
              <span aria-hidden="true" className="flex">
                {digits.map((d, i) => (
                  <span key={i} className="flex">
                    {i === 2 || i === 4 ? <span className="px-[0.02em]">:</span> : null}
                    <Digit d={d} />
                  </span>
                ))}
              </span>
            </p>
            <div className="mt-3 flex justify-center gap-3">
              <motion.button
                type="button"
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => onTracker("toggle")}
                aria-label={running ? "Pause timer" : "Start timer"}
                className="grid h-11 w-11 place-items-center rounded-full bg-white text-[#09090b] outline-none focus-visible:shadow-[0_0_0_3px_var(--fy-deep),0_0_0_5px_#ffffff]"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={running ? "p" : "s"}
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    transition={{ type: "spring", bounce: 0, duration: 0.35 }}
                  >
                    {running ? <Pause className="h-[18px] w-[18px]" fill="currentColor" strokeWidth={0} /> : <Play className="h-[18px] w-[18px] translate-x-px" fill="currentColor" strokeWidth={0} />}
                  </motion.span>
                </AnimatePresence>
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => onTracker("stop")}
                aria-label="Reset timer"
                className="grid h-11 w-11 place-items-center rounded-full bg-[#d63a3a] text-white outline-none focus-visible:shadow-[0_0_0_3px_var(--fy-deep),0_0_0_5px_#ffffff]"
              >
                <Square className="h-4 w-4" fill="currentColor" strokeWidth={0} />
              </motion.button>
            </div>
          </motion.section>
        </div>

        <Card area="tm" label="Team collaboration">
          <div className="flex items-center justify-between gap-2.5">
            <CardTitle>Team Collaboration</CardTitle>
            <FastLink href="/my-issues" className="fy-chip fy-focus inline-flex h-8 items-center rounded-lg px-3 text-[13px] font-medium transition-colors">
              View issues
            </FastLink>
          </div>
          {teamMembers.length ? (
            <ul className="mt-3.5 grid gap-3">
              {teamMembers.map((m, i) => (
                <motion.li key={m.id} custom={i + 2} variants={rowV} className="flex items-center gap-3">
                  <PastelAvatar name={m.name} src={m.avatarUrl} size={38} />
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate text-[14.5px] font-medium">{m.name}</span>
                    <span className="truncate text-[13px] text-[var(--fy-faint)]">
                      {m.issueRef ? (
                        <>
                          Working on{" "}
                          <FastLink href={`/issue/${m.issueRef}`} className="font-semibold text-[var(--fy-fg)] hover:underline">
                            {m.task}
                          </FastLink>
                        </>
                      ) : (
                        m.task
                      )}
                    </span>
                  </span>
                  <span className={`flex-none rounded-md px-2.5 py-0.5 text-[11.5px] font-medium shadow-[inset_0_0_0_1px_currentColor] ${pillCls[m.state]}`}>
                    {pillTxt[m.state]}
                  </span>
                </motion.li>
              ))}
            </ul>
          ) : (
            <p className="mt-3.5 text-[13.5px] text-[var(--fy-faint)]">Add teammates to a team to see active collaboration here.</p>
          )}
        </Card>

        <Card area="pg" className="flex flex-col" label="Issue progress">
          <CardTitle>Issue Progress</CardTitle>
          <Gauge stats={stats} />
          <ul className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-2 text-[13px] text-[var(--fy-muted-fg)]">
            <li className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="h-3 w-3 rounded-full bg-[var(--fy-700)]" />
              Completed
            </li>
            <li className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="h-3 w-3 rounded-full bg-[var(--fy-strong)]" />
              In Progress
            </li>
            <li className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="fy-sw-hatch h-3 w-3 rounded-full" />
              Pending
            </li>
          </ul>
        </Card>
      </div>

      {isAdmin && addingProject ? (
        <Dialog title="New project" onClose={() => setAddingProject(false)}>
          <Form
            submit="Create project"
            onSubmit={async (d) => {
              const ok = await act(
                saveProject(null, {
                  teamId: String(d.get("teamId")),
                  name: String(d.get("name")),
                  description: String(d.get("description") ?? ""),
                  status: String(d.get("status")) as ProjectStatus,
                  targetDate: String(d.get("targetDate")) || null,
                }),
                "Project created",
              );
              if (ok) {
                setAddingProject(false);
                router.refresh();
              }
            }}
          >
            <Field label="Project name" name="name" required maxLength={80} autoFocus placeholder="Payments API v2" />
            <div>
              <label className="label" htmlFor="dash-pteam">Team</label>
              <select id="dash-pteam" name="teamId" className="input">
                {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="dash-pstatus">Status</label>
                <select id="dash-pstatus" name="status" className="input" defaultValue="active">
                  {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{PROJECT_STATUS_LABEL[s]}</option>)}
                </select>
              </div>
              <Field label="Target date" name="targetDate" type="date" />
            </div>
            <div>
              <label className="label" htmlFor="dash-pdesc">Description</label>
              <textarea id="dash-pdesc" name="description" rows={2} className="input" placeholder="Optional summary" />
            </div>
          </Form>
        </Dialog>
      ) : null}
    </motion.div>
  );
}

function StatCard({
  title,
  value,
  note,
  trend,
  hero,
  tone = "default",
  area,
  href,
}: {
  title: string;
  value: number;
  note: string;
  trend?: number;
  hero?: boolean;
  tone?: "default" | "danger";
  area: string;
  href: string;
}) {
  return (
    <Card as="article" area={area} lift className={`flex min-h-[126px] flex-col xl:min-h-[136px] ${hero ? "fy-hero" : ""}`}>
      <div className="flex items-start justify-between gap-2.5">
        <h2 className="text-[14.5px] font-medium tracking-[-0.015em] sm:text-[15.5px]">{title}</h2>
        <FastLink
          href={href}
          aria-label={`Open ${title}`}
          className={`fy-focus grid h-8 w-8 flex-none place-items-center rounded-lg transition-[transform,background-color,color] duration-300 [transition-timing-function:cubic-bezier(.22,1,.36,1)] hover:rotate-45 ${
            hero
              ? "bg-white text-[var(--fy-950)] hover:bg-white/90"
              : "shadow-[inset_0_0_0_1px_var(--fy-border)] hover:bg-[var(--fy-fg)] hover:text-[var(--fy-card)]"
          }`}
        >
          <ArrowUpRight className="h-4 w-4" />
        </FastLink>
      </div>
      <p className="mb-1.5 mt-auto pt-2.5 text-[36px] font-semibold leading-none tracking-[-0.04em] sm:text-[42px]">
        <CountUp value={value} />
      </p>
      <p
        className={`flex items-center gap-2 text-[12.5px] sm:text-[13px] ${
          hero ? "text-white/75" : tone === "danger" ? "font-medium text-[var(--fy-rose)]" : trend === undefined ? "text-[var(--fy-text)]" : "text-[var(--fy-muted-fg)]"
        }`}
      >
        {trend !== undefined ? (
          <span className="inline-flex items-center gap-px rounded-[5px] px-1 text-[10.5px] leading-4 shadow-[inset_0_0_0_1px_currentColor]">
            {trend}
            <ChevronUp className="h-2.5 w-2.5" strokeWidth={2.6} />
          </span>
        ) : null}
        {note}
      </p>
    </Card>
  );
}

function BarsCard({ bars }: { bars: DashboardBar[] }) {
  const cardRef = useRef<HTMLElement | null>(null);
  const barRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const initialPeak = Math.max(0, bars.findIndex((b) => b.kind === "dark"));
  const [sel, setSel] = useState(initialPeak);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [ready, setReady] = useState(false);
  const id = useId();

  useLayoutEffect(() => {
    const place = () => {
      const c = cardRef.current;
      const b = barRefs.current[sel];
      const t = tipRef.current;
      if (!c || !b || !t) return;
      const cr = c.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      setPos({ x: br.left + br.width / 2 - cr.left - t.offsetWidth / 2, y: br.top - cr.top - t.offsetHeight - 12 });
    };
    place();
    const c = cardRef.current;
    if (!c) return;
    const ro = new ResizeObserver(place);
    ro.observe(c);
    return () => ro.disconnect();
  }, [sel, ready]);

  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 700);
    return () => window.clearTimeout(t);
  }, []);

  const b = bars[sel] ?? bars[0];
  return (
    <motion.section
      ref={(el) => { cardRef.current = el; }}
      variants={{ hidden: { opacity: 0, y: 24 }, show: { opacity: 1, y: 0, transition: { duration: 0.65, ease: E_OUT } } }}
      style={{ gridArea: "an" }}
      aria-labelledby={`${id}-h`}
      className="relative flex min-w-0 flex-col rounded-xl bg-[var(--fy-card)] p-4 shadow-[0_0_0_1px_var(--fy-border),var(--fy-shadow)] sm:p-5"
    >
      <CardTitle id={`${id}-h`}>Team Activity</CardTitle>
      <p className="sr-only">Daily issue activity across the last 7 days. Hatched bars represent quiet days.</p>
      <ol className="mt-4 grid min-h-[168px] flex-1 grid-cols-7 gap-2.5 sm:gap-3 xl:min-h-[156px]">
        {bars.map((bar, i) => (
          <li key={bar.dayKey} className="grid min-w-0 grid-rows-[1fr_auto] gap-2">
            <button
              ref={(el) => { barRefs.current[i] = el; }}
              type="button"
              aria-label={`${bar.full}, ${bar.count} ${bar.count === 1 ? "update" : "updates"}`}
              aria-pressed={sel === i}
              onPointerEnter={() => setSel(i)}
              onFocus={() => setSel(i)}
              onClick={() => setSel(i)}
              style={{ height: `${bar.pct}%` }}
              className="fy-focus relative min-h-9 w-full self-end overflow-hidden rounded-lg [-webkit-tap-highlight-color:transparent]"
            >
              <motion.span
                initial={{ y: "101%" }}
                animate={{ y: "0%" }}
                transition={{ duration: 0.9, ease: E_P4, delay: 0.3 + i * 0.06 }}
                className={`absolute inset-0 rounded-[inherit] transition-[filter] hover:brightness-110 ${
                  bar.kind === "plan"
                    ? "fy-hatch"
                    : bar.kind === "mid"
                      ? "bg-[var(--fy-700)]"
                      : bar.kind === "light"
                        ? "bg-[var(--fy-400)]"
                        : "bg-[var(--fy-strong)]"
                }`}
              />
            </button>
            <span aria-hidden="true" className={`text-center text-[13px] ${sel === i ? "font-semibold text-[var(--fy-fg)]" : "text-[var(--fy-faint)]"}`}>
              {bar.letter}
            </span>
          </li>
        ))}
      </ol>
      {b ? (
        <motion.div
          ref={tipRef}
          aria-hidden="true"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ x: pos.x, y: pos.y, opacity: ready ? 1 : 0, scale: ready ? 1 : 0.8 }}
          transition={{ x: { duration: 0.38, ease: E_OUT }, y: { duration: 0.38, ease: E_OUT }, opacity: { duration: 0.25 }, scale: { type: "spring", bounce: 0, duration: 0.4 } }}
          className="fy-stem pointer-events-none absolute left-0 top-0 z-[2] whitespace-nowrap rounded-md bg-[var(--fy-card)] px-2.5 py-0.5 text-[11.5px] font-semibold shadow-[0_0_0_1px_var(--fy-border),0_6px_16px_-8px_rgb(0_0_0/0.4)]"
        >
          {b.count === 0 ? "Quiet" : `${b.count} ${b.count === 1 ? "event" : "events"}`}
        </motion.div>
      ) : null}
    </motion.section>
  );
}

function Digit({ d }: { d: number }) {
  return (
    <span className="inline-block h-[1.15em] overflow-hidden leading-[1.15]">
      <motion.span className="grid" initial={{ y: "0%" }} animate={{ y: `${-d * 10}%` }} transition={{ duration: 0.45, ease: E_OUT }}>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <span key={n} className="h-[1.15em]">{n}</span>
        ))}
      </motion.span>
    </span>
  );
}

function Gauge({ stats }: { stats: { total: number; done: number; running: number; pending: number } }) {
  const raw = useId();
  const pid = `fy-hatch-${raw.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const share = (v: number) => (stats.total ? (v / stats.total) * 100 : 0);
  const donePct = Math.round(share(stats.done));
  const pct = useCountUp(donePct, { duration: 1.1, delay: 0.35 });
  let at = 0;
  const segs = ([
    { k: "done", val: stats.done, stroke: "var(--fy-700)" },
    { k: "running", val: stats.running, stroke: "var(--fy-strong)" },
    { k: "pending", val: stats.pending, stroke: `url(#${pid})` },
  ] as const).map((item) => {
    const len = stats.total ? share(item.val) : item.k === "pending" ? 100 : 0;
    const s = { ...item, len, off: -at };
    at += len;
    return s;
  });
  const D = "M32 120a98 98 0 0 1 196 0";
  return (
    <div className="relative mx-auto mt-2.5 grid w-full max-w-[260px] flex-1 place-items-end">
      <svg viewBox="0 0 260 142" className="h-auto w-full overflow-visible" aria-hidden="true">
        <defs>
          <pattern id={pid} patternUnits="userSpaceOnUse" width="8" height="8">
            <rect width="8" height="8" style={{ fill: "var(--fy-card)" }} />
            <path d="M-2 2l4-4M0 8l8-8M6 10l4-4" style={{ stroke: "var(--fy-hatch)", strokeWidth: 2 }} />
          </pattern>
        </defs>
        <path d={D} pathLength={100} fill="none" strokeWidth={38} strokeLinecap="round" style={{ stroke: "var(--fy-muted)" }} />
        {[...segs].reverse().map((s, i) => (
          <motion.path
            key={s.k}
            d={D}
            pathLength={100}
            fill="none"
            strokeWidth={38}
            strokeLinecap="round"
            style={{ stroke: s.stroke }}
            initial={{ strokeDasharray: "0 100", strokeDashoffset: 0, opacity: 0 }}
            animate={{ strokeDasharray: `${s.len} 100`, strokeDashoffset: s.off, opacity: s.len < 0.5 ? 0 : 1 }}
            transition={{ duration: 1.1, ease: E_INOUT, delay: 0.3 + (2 - i) * 0.08 }}
          />
        ))}
      </svg>
      <p className="absolute inset-x-0 bottom-0 grid justify-items-center">
        <span className="text-[38px] font-semibold leading-none tracking-[-0.05em] xl:text-[42px]">{Math.round(pct)}%</span>
        <span className="mt-1 text-[13px] text-[var(--fy-muted-fg)]">Issues Done</span>
      </p>
    </div>
  );
}
