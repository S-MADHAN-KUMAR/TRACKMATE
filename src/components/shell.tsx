"use client";
import { usePathname, useRouter } from "next/navigation";
import { createContext, Suspense, use, useContext, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "motion/react";
import {
  Bell,
  CalendarDays,
  Ellipsis,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  LogOut,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  SquareCheckBig,
  Sun,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { createIssue, markRead, signOut } from "@/app/actions";
import type { Status } from "@/lib/constants";
import type { IssueRow, TeamMeta } from "@/lib/services/issues";
import { FastLink } from "./fast-link";
import { E_OUT, FernlyMark, PastelAvatar } from "./fernly";
import { StatusIcon } from "./icons";
import { AssigneePicker, LabelPicker, PriorityPicker, ProjectPicker, StatusPicker } from "./pickers";
import { metaByTeam } from "./team-meta";
import { useTheme } from "./theme-provider";
import { useAct, useToast } from "./toast";
import { Ago, Dialog, Form } from "./ui";

type TeamLite = { id: string; key: string; name: string; color: string };
type NoticeLite = {
  id: string;
  text: string;
  readAt: Date | null;
  createdAt: Date;
  actorName: string | null;
  actorAvatarUrl?: string | null;
  title: string;
  number: number;
  teamKey: string;
};
type ShellStats = { open: number; pct: number };
type Draft = { teamId?: string; status?: Status };

const NewIssueCtx = createContext<(d?: Draft) => void>(() => {});
export const useNewIssue = () => useContext(NewIssueCtx);

const PRIMARY_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/my-issues", label: "My issues", icon: SquareCheckBig },
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/daily-updates", label: "Daily updates", icon: CalendarDays },
  { href: "/teams", label: "Your teams", icon: Users },
  { href: "/rank-board", label: "Rank board", icon: Trophy },
  { href: "/projects", label: "Projects", icon: FolderKanban },
] as const;

export function Shell({
  user,
  teams,
  unread,
  notices,
  children,
}: {
  user: { name: string; username: string; email: string; role: string; avatarUrl?: string | null };
  teams: TeamLite[];
  unread: Promise<number>;
  notices: Promise<NoticeLite[]>;
  summary?: Promise<ShellStats>;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const dark = theme === "dark";
  const [draft, setDraft] = useState<Draft | null>(null);
  const [searching, setSearching] = useState(false);
  const [tray, setTray] = useState(false);
  const bellRef = useRef<HTMLButtonElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  const pathTeam = teams.find(
    (t) => path.toUpperCase().startsWith(`/TEAM/${t.key}`) || path.toUpperCase().startsWith(`/ISSUE/${t.key}-`),
  );
  const openNew = (d: Draft = {}) => setDraft({ teamId: pathTeam?.id ?? teams[0]?.id, ...d });

  const latest = useRef(openNew);
  useEffect(() => { latest.current = openNew; });
  useEffect(() => { setTray(false); }, [path]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearching(true);
        return;
      }
      const el = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || el.closest("input, textarea, select, dialog, [popover]")) return;
      if (e.key === "c") { e.preventDefault(); latest.current(); }
      if (e.key === "/") { e.preventDefault(); setSearching(true); }
    };
    let last = Date.now();
    const onFocus = () => {
      if (Date.now() - last > 120_000) {
        last = Date.now();
        router.refresh();
      }
    };
    addEventListener("keydown", onKey);
    addEventListener("focus", onFocus);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("focus", onFocus);
    };
  }, [router]);

  const activeKey =
    path === "/" ? "/"
    : path.startsWith("/my-issues") ? "/my-issues"
    : path.startsWith("/inbox") ? "/inbox"
    : path.startsWith("/daily-updates") ? "/daily-updates"
    : path.startsWith("/teams") ? "/teams"
    : path.startsWith("/rank-board") ? "/rank-board"
    : path.startsWith("/projects") ? "/projects"
    : path.startsWith("/settings") ? "/settings"
    : pathTeam ? `/team/${pathTeam.key}`
    : "/";

  return (
    <MotionConfig reducedMotion="user">
      <NewIssueCtx value={openNew}>
        <div className="flex min-h-dvh w-full bg-[var(--fy-sidebar)] lg:h-dvh lg:overflow-hidden">
          <Sidebar
            activeKey={activeKey}
            user={user}
            teams={teams}
            unread={unread}
          />

          <div className="flex min-w-0 flex-1 flex-col bg-[var(--fy-bg)] lg:mt-2 lg:min-h-0 lg:rounded-tl-2xl lg:border-l lg:border-t lg:border-[var(--fy-border)]">
            <header className="relative z-30 flex h-14 flex-none items-center gap-2.5 border-b border-[var(--fy-border)] px-4 sm:gap-3 sm:px-6">
              <FastLink href="/" className="grid h-9 w-9 flex-none place-items-center lg:hidden" aria-label="Trackmate home">
                <FernlyMark className="h-7 w-7" />
              </FastLink>

              <button
                type="button"
                onClick={() => setSearching(true)}
                aria-label="Search issues"
                className="fy-focus relative flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-lg bg-[var(--fy-card)] px-3.5 text-left text-[14.5px] text-[var(--fy-faint)] shadow-[inset_0_0_0_1px_var(--fy-border)] transition-colors hover:bg-[var(--fy-soft)]/50 sm:max-w-[360px]"
              >
                <Search className="h-4 w-4 shrink-0 text-[var(--fy-muted-fg)]" strokeWidth={2} />
                <span className="truncate">Search issues or keys…</span>
                <kbd className="ml-auto hidden rounded border border-[var(--fy-border)] bg-[var(--fy-muted)] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[var(--fy-muted-fg)] sm:inline-block">
                  /
                </kbd>
              </button>

              <div className="ml-auto flex items-center gap-2">
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  onClick={() => openNew()}
                  title="New issue (C)"
                  aria-label="New issue"
                  className="fy-primary fy-focus grid h-10 w-10 place-items-center rounded-lg sm:flex sm:w-auto sm:items-center sm:gap-1.5 sm:px-3.5"
                >
                  <Plus className="h-4 w-4" strokeWidth={2.2} />
                  <span className="hidden text-[14px] font-medium sm:inline">New issue</span>
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  onClick={toggleTheme}
                  aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
                  className="fy-focus relative grid h-10 w-10 place-items-center overflow-hidden rounded-lg bg-[var(--fy-card)] shadow-[inset_0_0_0_1px_var(--fy-border)]"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={theme}
                      initial={{ y: 8, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: -8, opacity: 0 }}
                      transition={{ duration: 0.25, ease: E_OUT }}
                    >
                      {dark ? <Sun className="h-[18px] w-[18px]" strokeWidth={1.9} /> : <Moon className="h-[18px] w-[18px]" strokeWidth={1.9} />}
                    </motion.span>
                  </AnimatePresence>
                </motion.button>

                <div className="sm:relative">
                  <motion.button
                    ref={bellRef}
                    type="button"
                    whileHover={{ y: -1 }}
                    onClick={() => setTray((o) => !o)}
                    aria-expanded={tray}
                    aria-label="Notifications"
                    className="fy-focus relative grid h-10 w-10 place-items-center rounded-lg bg-[var(--fy-card)] shadow-[inset_0_0_0_1px_var(--fy-border)]"
                  >
                    <Bell className="h-[18px] w-[18px]" strokeWidth={1.9} />
                    <Suspense>
                      <UnreadDot count={unread} />
                    </Suspense>
                  </motion.button>
                  <AnimatePresence>
                    {tray ? (
                      <Suspense>
                        <NotificationTray notices={notices} bellRef={bellRef} onClose={() => setTray(false)} />
                      </Suspense>
                    ) : null}
                  </AnimatePresence>
                </div>
              </div>
            </header>

            <main
              ref={mainRef}
              className="fy-scroll min-w-0 flex-1 px-4 pb-24 pt-5 sm:px-6 lg:min-h-0 lg:overflow-y-auto lg:pb-6"
            >
              {children}
            </main>
          </div>
        </div>

        <MobileTabBar activeKey={activeKey} teams={teams} user={user} unread={unread} />

        {draft ? <NewIssueDialog draft={draft} teams={teams} onClose={() => setDraft(null)} /> : null}
        {searching ? <SearchDialog onClose={() => setSearching(false)} /> : null}
      </NewIssueCtx>
    </MotionConfig>
  );
}

function Sidebar({
  activeKey,
  user,
  teams,
  unread,
}: {
  activeKey: string;
  user: { name: string; username: string; role: string; avatarUrl?: string | null };
  teams: TeamLite[];
  unread: Promise<number>;
}) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);

  const linkCls = (active: boolean) =>
    `fy-focus-in group relative flex h-10 w-full items-center gap-3 overflow-hidden rounded-lg px-[11px] text-left text-[14.5px] transition-colors duration-150 ${
      active
        ? "bg-[var(--fy-soft)] font-semibold text-[var(--fy-fg)]"
        : "text-[var(--fy-muted-fg)] hover:bg-[var(--fy-card)] hover:text-[var(--fy-fg)]"
    }`;

  const labelStyle = {
    opacity: open ? 1 : 0,
    width: open ? "auto" : 0,
  };

  return (
    <motion.aside
      aria-label="Workspace"
      initial={false}
      animate={{ width: open ? 244 : 64 }}
      transition={{ duration: reduce ? 0 : 0.22, ease: E_OUT }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
      className="fy-noscroll hidden h-full flex-none flex-col justify-between overflow-x-hidden overflow-y-auto bg-[var(--fy-sidebar)] px-2.5 py-4 lg:flex"
    >
      <div className="flex flex-1 flex-col overflow-x-hidden">
        <FastLink
          href="/"
          title="Trackmate"
          className="fy-focus-in flex h-10 items-center gap-3 overflow-hidden rounded-lg px-1.5"
        >
          <FernlyMark className="h-8 w-8 shrink-0" />
          <motion.span
            initial={false}
            animate={labelStyle}
            transition={{ duration: reduce ? 0 : 0.16, ease: E_OUT }}
            className="overflow-hidden whitespace-nowrap text-[19px] font-semibold tracking-[-0.025em] text-[var(--fy-fg)]"
          >
            Trackmate
          </motion.span>
        </FastLink>

        <nav aria-label="Menu" className="mt-6">
          <ul className="space-y-1">
            {PRIMARY_ITEMS.map((item) => {
              if (item.href === "/projects" && user.role !== "admin") return null;
              if (item.href === "/daily-updates" && user.role === "admin") return null;
              const Icon = item.icon;
              const on = activeKey === item.href;
              return (
                <li key={item.href}>
                  <FastLink
                    shell
                    href={item.href}
                    title={open ? undefined : item.label}
                    aria-label={item.label}
                    aria-current={on ? "page" : undefined}
                    className={linkCls(on)}
                  >
                    <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
                      <Icon className={`h-5 w-5 ${on ? "text-[var(--fy-mark)]" : ""}`} strokeWidth={1.85} />
                      {item.href === "/inbox" && !open ? (
                        <Suspense>
                          <UnreadMiniDot count={unread} />
                        </Suspense>
                      ) : null}
                    </span>
                    <motion.span
                      initial={false}
                      animate={labelStyle}
                      transition={{ duration: reduce ? 0 : 0.16, ease: E_OUT }}
                      className="overflow-hidden whitespace-nowrap"
                    >
                      {item.label}
                    </motion.span>
                    {item.href === "/inbox" && open ? (
                      <Suspense>
                        <UnreadBadge count={unread} />
                      </Suspense>
                    ) : null}
                  </FastLink>
                </li>
              );
            })}
          </ul>
        </nav>

        {teams.length > 0 ? (
          <nav aria-label="Teams" className="mt-3 border-t border-[var(--fy-border)] pt-3">
            <ul className="space-y-1">
              {teams.map((t) => {
                const href = `/team/${t.key}`;
                const on = activeKey === href;
                return (
                  <li key={t.id}>
                    <FastLink
                      shell
                      href={href}
                      title={open ? undefined : t.name}
                      aria-label={t.name}
                      aria-current={on ? "page" : undefined}
                      className={linkCls(on)}
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                        <span aria-hidden style={{ background: t.color }} className="h-2.5 w-2.5 rounded-full ring-2 ring-[var(--fy-sidebar)]" />
                      </span>
                      <motion.span
                        initial={false}
                        animate={labelStyle}
                        transition={{ duration: reduce ? 0 : 0.16, ease: E_OUT }}
                        className="overflow-hidden whitespace-nowrap"
                      >
                        {t.name}
                      </motion.span>
                    </FastLink>
                  </li>
                );
              })}
            </ul>
          </nav>
        ) : null}

        <nav aria-label="General" className="mt-3 border-t border-[var(--fy-border)] pt-3">
          <ul className="space-y-1">
            {user.role === "admin" ? (
              <li>
                <FastLink
                  shell
                  href="/admin"
                  title={open ? undefined : "Admin"}
                  aria-label="Admin"
                  className={linkCls(false)}
                >
                  <ShieldCheck className="h-5 w-5 shrink-0" strokeWidth={1.85} />
                  <motion.span
                    initial={false}
                    animate={labelStyle}
                    transition={{ duration: reduce ? 0 : 0.16, ease: E_OUT }}
                    className="overflow-hidden whitespace-nowrap"
                  >
                    Admin
                  </motion.span>
                </FastLink>
              </li>
            ) : null}
            <li>
              <FastLink
                shell
                href="/settings"
                title={open ? undefined : "Settings"}
                aria-label="Settings"
                aria-current={activeKey === "/settings" ? "page" : undefined}
                className={linkCls(activeKey === "/settings")}
              >
                <Settings className={`h-5 w-5 shrink-0 ${activeKey === "/settings" ? "text-[var(--fy-mark)]" : ""}`} strokeWidth={1.85} />
                <motion.span
                  initial={false}
                  animate={labelStyle}
                  transition={{ duration: reduce ? 0 : 0.16, ease: E_OUT }}
                  className="overflow-hidden whitespace-nowrap"
                >
                  Settings
                </motion.span>
              </FastLink>
            </li>
            <li>
              <form action={signOut}>
                <button
                  type="submit"
                  title={open ? undefined : "Sign out"}
                  aria-label="Sign out"
                  className={linkCls(false)}
                >
                  <LogOut className="h-5 w-5 shrink-0" strokeWidth={1.85} />
                  <motion.span
                    initial={false}
                    animate={labelStyle}
                    transition={{ duration: reduce ? 0 : 0.16, ease: E_OUT }}
                    className="overflow-hidden whitespace-nowrap"
                  >
                    Sign out
                  </motion.span>
                </button>
              </form>
            </li>
          </ul>
        </nav>
      </div>

      <FastLink
        href="/settings"
        title={open ? undefined : user.name}
        aria-label={`Account settings for ${user.name}`}
        className="fy-focus-in mt-4 flex h-11 items-center gap-3 overflow-hidden rounded-lg px-1.5 transition-colors hover:bg-[var(--fy-card)]"
      >
        <PastelAvatar name={user.name} src={user.avatarUrl} size={32} />
        <motion.span
          initial={false}
          animate={labelStyle}
          transition={{ duration: reduce ? 0 : 0.16, ease: E_OUT }}
          className="overflow-hidden whitespace-nowrap text-[14px] font-medium text-[var(--fy-fg)]"
        >
          {user.name}
        </motion.span>
      </FastLink>
    </motion.aside>
  );
}

function UnreadMiniDot({ count }: { count: Promise<number> }) {
  const n = use(count);
  if (!n) return null;
  return (
    <span
      aria-label={`${n} unread`}
      className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[var(--fy-rose)] ring-2 ring-[var(--fy-sidebar)]"
    />
  );
}

function UnreadBadge({ count }: { count: Promise<number> }) {
  const n = use(count);
  if (!n) return null;
  return (
    <motion.span
      key={n}
      initial={{ scale: 0.6 }}
      animate={{ scale: 1 }}
      transition={{ type: "spring", bounce: 0, duration: 0.35 }}
      aria-label={`${n} unread`}
      className="ml-auto rounded bg-[var(--fy-700)] px-1.5 py-px text-[10.5px] font-semibold text-white"
    >
      {n > 99 ? "99+" : n}
    </motion.span>
  );
}

function UnreadDot({ count }: { count: Promise<number> }) {
  const n = use(count);
  if (!n) return null;
  return (
    <span
      aria-label={`${n} unread`}
      className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[var(--fy-rose)] shadow-[0_0_0_1.5px_var(--fy-card)]"
    />
  );
}

function NotificationTray({
  notices,
  bellRef,
  onClose,
}: {
  notices: Promise<NoticeLite[]>;
  bellRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}) {
  const items = use(notices);
  const ref = useRef<HTMLDivElement | null>(null);
  const act = useAct();
  const router = useRouter();
  const hasUnread = items.some((n) => !n.readAt);

  useEffect(() => {
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node) && !bellRef.current?.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); bellRef.current?.focus(); }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [onClose, bellRef]);

  return (
    <motion.div
      ref={ref}
      role="dialog"
      aria-label="Notifications"
      initial={{ opacity: 0, scale: 0.94, y: -8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: -4, transition: { duration: 0.14 } }}
      transition={{ type: "spring", bounce: 0, duration: 0.4 }}
      className="fixed inset-x-2 top-[58px] z-50 origin-top-right rounded-xl bg-[var(--fy-card)] p-3 shadow-[var(--fy-pop)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-[330px]"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[13.5px] font-semibold">Notifications</p>
        {hasUnread ? (
          <button
            type="button"
            onClick={async () => { await act(markRead(), "Marked all read"); router.refresh(); }}
            className="fy-focus rounded text-[12px] font-semibold text-[var(--fy-text)] hover:underline hover:underline-offset-[3px]"
          >
            Mark all read
          </button>
        ) : null}
      </div>

      {items.length ? (
        <ul className="grid gap-1">
          {items.slice(0, 5).map((n) => (
            <li key={n.id}>
              <FastLink
                href={`/issue/${n.teamKey}-${n.number}`}
                onClick={onClose}
                className={`fy-focus flex w-full items-start gap-2.5 rounded-lg p-2 text-left text-[12.5px] leading-[1.35] text-[var(--fy-muted-fg)] transition-colors hover:bg-[var(--fy-muted)] ${!n.readAt ? "bg-[var(--fy-soft)]" : ""}`}
              >
                <PastelAvatar name={n.actorName ?? "Former user"} src={n.actorAvatarUrl} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">
                    <b className="font-semibold text-[var(--fy-fg)]">{n.actorName ?? "Former user"}</b> {n.text}{" "}
                    <b className="font-semibold text-[var(--fy-fg)]">{n.teamKey}-{n.number}</b>
                  </span>
                  <span className="block truncate text-[12px] text-[var(--fy-fg)]/80">{n.title}</span>
                  <span className="mt-0.5 block text-[11px] text-[var(--fy-faint)]"><Ago date={n.createdAt} /></span>
                </span>
              </FastLink>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-4 text-center text-[13px] text-[var(--fy-faint)]">You’re all caught up.</p>
      )}

      <FastLink
        href="/inbox"
        onClick={onClose}
        className="mt-2 block rounded-lg bg-[var(--fy-muted)] py-1.5 text-center text-[12.5px] font-semibold text-[var(--fy-fg)] transition-colors hover:bg-[var(--fy-soft)]"
      >
        Open inbox
      </FastLink>
    </motion.div>
  );
}

function MobileTabBar({
  activeKey,
  teams,
  user,
  unread,
}: {
  activeKey: string;
  teams: TeamLite[];
  user: { name: string; role: string };
  unread: Promise<number>;
}) {
  const [open, setOpen] = useState(false);
  const moreOn =
    activeKey === "/inbox" ||
    activeKey === "/daily-updates" ||
    activeKey === "/rank-board" ||
    activeKey === "/settings" ||
    (user.role === "admin" && activeKey === "/teams") ||
    activeKey.startsWith("/team/");

  const cell = (on: boolean) =>
    `fy-focus-in relative flex h-12 w-full flex-col items-center justify-center gap-0.5 rounded-lg text-[10.5px] font-semibold leading-none transition-colors ${
      on ? "text-white" : "text-[var(--fy-muted-fg)] hover:text-[var(--fy-fg)]"
    }`;

  return (
    <div className="lg:hidden">
      <AnimatePresence>
        {open ? (
          <motion.button
            type="button"
            tabIndex={-1}
            aria-label="Close more pages"
            onClick={() => setOpen(false)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[39] cursor-default bg-[rgb(0_0_0/0.45)] backdrop-blur-[2px]"
          />
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {open ? (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="More pages"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98, transition: { duration: 0.15 } }}
            transition={{ type: "spring", bounce: 0, duration: 0.4 }}
            className="fixed inset-x-3 bottom-[calc(74px+env(safe-area-inset-bottom))] z-[41] mx-auto max-w-[340px] origin-bottom-right rounded-xl bg-[var(--fy-card)] p-2 shadow-[var(--fy-pop)]"
          >
            <div className="flex items-center justify-between px-2.5 pb-1 pt-0.5">
              <p className="text-[13.5px] font-semibold">More</p>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="grid h-8 w-8 place-items-center rounded-lg text-[var(--fy-muted-fg)] hover:bg-[var(--fy-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-1 grid gap-0.5">
              <li>
                <FastLink href="/inbox" onClick={() => setOpen(false)} className="flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] hover:bg-[var(--fy-muted)]">
                  <Inbox className="h-4 w-4" strokeWidth={1.85} />
                  <span>Inbox</span>
                  <Suspense><UnreadBadge count={unread} /></Suspense>
                </FastLink>
              </li>
              {user.role !== "admin" ? (
                <li>
                  <FastLink href="/daily-updates" onClick={() => setOpen(false)} className="flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] hover:bg-[var(--fy-muted)]">
                    <CalendarDays className="h-4 w-4" strokeWidth={1.85} />
                    <span>Daily updates</span>
                  </FastLink>
                </li>
              ) : null}
              <li>
                <FastLink href="/rank-board" onClick={() => setOpen(false)} className="flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] hover:bg-[var(--fy-muted)]">
                  <Trophy className="h-4 w-4" strokeWidth={1.85} />
                  <span>Rank board</span>
                </FastLink>
              </li>
              {user.role === "admin" ? (
                <li>
                  <FastLink href="/teams" onClick={() => setOpen(false)} className="flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] hover:bg-[var(--fy-muted)]">
                    <Users className="h-4 w-4" strokeWidth={1.85} />
                    <span>Your teams</span>
                  </FastLink>
                </li>
              ) : null}
              {teams.map((t) => (
                <li key={t.id}>
                  <FastLink href={`/team/${t.key}`} onClick={() => setOpen(false)} className="flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] hover:bg-[var(--fy-muted)]">
                    <span style={{ background: t.color }} className="h-2.5 w-2.5 rounded-full" />
                    <span className="truncate">{t.name}</span>
                  </FastLink>
                </li>
              ))}
              {user.role === "admin" ? (
                <li>
                  <FastLink href="/admin" onClick={() => setOpen(false)} className="flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] hover:bg-[var(--fy-muted)]">
                    <ShieldCheck className="h-4 w-4" strokeWidth={1.85} />
                    <span>Admin console</span>
                  </FastLink>
                </li>
              ) : null}
              <li>
                <FastLink href="/settings" onClick={() => setOpen(false)} className="flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] hover:bg-[var(--fy-muted)]">
                  <Settings className="h-4 w-4" strokeWidth={1.85} />
                  <span>Settings</span>
                </FastLink>
              </li>
              <li>
                <form action={signOut}>
                  <button type="submit" className="flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13.5px] text-[var(--fy-muted-fg)] hover:bg-[var(--fy-muted)]">
                    <LogOut className="h-4 w-4" strokeWidth={1.85} />
                    <span>Sign out</span>
                  </button>
                </form>
              </li>
            </ul>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <nav aria-label="Primary" className="fixed inset-x-0 bottom-2 z-40 flex justify-center px-3 pb-[env(safe-area-inset-bottom)]">
        <ul className="grid w-full max-w-[340px] grid-cols-4 gap-1 rounded-xl bg-[var(--fy-card)] p-1 shadow-[0_0_0_1px_var(--fy-border),0_14px_32px_-12px_rgb(0_0_0/0.45)]">
          {([
            { href: "/", label: "Home", icon: LayoutDashboard },
            { href: "/my-issues", label: "Issues", icon: SquareCheckBig },
            user.role === "admin"
              ? { href: "/projects", label: "Projects", icon: FolderKanban }
              : { href: "/teams", label: "Teams", icon: Users },
          ] as const).map((item) => {
            const on = activeKey === item.href;
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <FastLink shell href={item.href} aria-current={on ? "page" : undefined} className={cell(on)}>
                  {on ? <motion.span layoutId="fy-mob-pill" className="fy-primary absolute inset-0 rounded-lg" transition={{ type: "spring", bounce: 0, duration: 0.4 }} /> : null}
                  <Icon className="relative h-4 w-4" strokeWidth={1.85} />
                  <span className="relative">{item.label}</span>
                </FastLink>
              </li>
            );
          })}
          <li>
            <button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={cell(moreOn)}>
              {moreOn ? <motion.span layoutId="fy-mob-pill" className="fy-primary absolute inset-0 rounded-lg" transition={{ type: "spring", bounce: 0, duration: 0.4 }} /> : null}
              <Ellipsis className="relative h-4 w-4" strokeWidth={1.85} />
              <span className="relative">More</span>
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}

const NO_META: TeamMeta = { people: [], projects: [], labels: [] };

function NewIssueDialog({ draft, teams, onClose }: { draft: Draft; teams: TeamLite[]; onClose: () => void }) {
  const act = useAct();
  const toast = useToast();
  const [teamId, setTeamId] = useState(draft.teamId ?? "");
  const [loaded, setLoaded] = useState<{ teamId: string; meta: TeamMeta }>();
  const meta = (loaded?.teamId === teamId ? loaded.meta : metaByTeam.get(teamId)) ?? NO_META;
  const [f, setF] = useState({
    status: draft.status ?? ("todo" as Status),
    priority: 0,
    assigneeId: null as string | null,
    projectId: null as string | null,
    labelIds: [] as string[],
    dueDate: null as string | null,
  });

  useEffect(() => {
    if (!teamId) return;
    const stop = new AbortController();
    fetch(`/api/teams/${teamId}/meta`, { signal: stop.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((fresh: TeamMeta) => { metaByTeam.set(teamId, fresh); setLoaded({ teamId, meta: fresh }); })
      .catch(() => { if (!stop.signal.aborted) toast("Could not load this team’s people and projects.", true); });
    return () => stop.abort();
  }, [teamId, toast]);

  if (!teams.length) {
    return (
      <Dialog title="New issue" onClose={onClose}>
        <p className="text-[var(--fy-muted-fg)]">Issues belong to a team, and you are not in one yet. An admin can create a team or add you to one.</p>
      </Dialog>
    );
  }

  return (
    <Dialog title="New issue" onClose={onClose} wide>
      <Form
        submit="Create issue"
        onSubmit={async (d) => {
          const r = await act(createIssue({ teamId, title: String(d.get("title")), description: String(d.get("description")), ...f }));
          if (!r) return;
          toast(`Created ${r.data.identifier}`);
          onClose();
        }}
      >
        <select
          aria-label="Team"
          className="input h-8 w-auto rounded-lg px-2.5 text-[13px]"
          value={teamId}
          onChange={(e) => { setTeamId(e.target.value); setF({ ...f, assigneeId: null, projectId: null }); }}
        >
          {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <input
          name="title"
          aria-label="Title"
          placeholder="Issue title"
          required
          maxLength={300}
          autoFocus
          className="w-full bg-transparent text-[17px] font-semibold tracking-[-0.02em] outline-none placeholder:text-[var(--fy-faint)]"
        />
        <textarea
          name="description"
          aria-label="Description"
          placeholder="Add a description…"
          rows={4}
          className="w-full resize-y rounded-lg border border-[var(--fy-border)] bg-[var(--fy-muted)] px-3 py-2 text-[13.5px] outline-none placeholder:text-[var(--fy-faint)] focus-visible:border-[var(--fy-600)]"
        />
        <div className="flex flex-wrap items-center gap-1.5 border-y border-[var(--fy-border)] py-2">
          <StatusPicker full value={f.status} onChange={(status) => setF({ ...f, status })} />
          <PriorityPicker full value={f.priority} onChange={(priority) => setF({ ...f, priority })} />
          <AssigneePicker full people={meta.people} value={f.assigneeId} onChange={(assigneeId) => setF({ ...f, assigneeId })} />
          <ProjectPicker projects={meta.projects} value={f.projectId} onChange={(projectId) => setF({ ...f, projectId })} />
          <LabelPicker labels={meta.labels} value={f.labelIds} onChange={(labelIds) => setF({ ...f, labelIds })} />
          <label className="ml-1 flex items-center gap-1.5 rounded-md bg-[var(--fy-muted)] px-2.5 py-1 text-[12px] text-[var(--fy-muted-fg)]">
            Due
            <input
              type="date"
              className="bg-transparent text-[var(--fy-fg)] outline-none"
              value={f.dueDate ?? ""}
              onChange={(e) => setF({ ...f, dueDate: e.target.value || null })}
            />
          </label>
        </div>
      </Form>
    </Dialog>
  );
}

function SearchDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; rows: IssueRow[]; failed?: boolean }>({ q: "", rows: [] });
  const [at, setAt] = useState(0);

  useEffect(() => {
    if (!q.trim()) return;
    const stop = new AbortController();
    const t = setTimeout(
      () =>
        fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: stop.signal })
          .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
          .then((rows) => { setFound({ q, rows }); setAt(0); })
          .catch(() => { if (!stop.signal.aborted) setFound({ q, rows: [], failed: true }); }),
      160,
    );
    return () => { clearTimeout(t); stop.abort(); };
  }, [q]);

  const rows = q.trim() ? found.rows : [];
  const go = (i?: IssueRow) => {
    if (i) {
      onClose();
      router.push(`/issue/${i.teamKey}-${i.number}`);
    }
  };

  return (
    <Dialog title="Search issues" onClose={onClose} wide>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--fy-muted-fg)]" />
        <input
          className="input h-10 rounded-lg pl-9 pr-3 text-[14.5px]"
          autoFocus
          aria-label="Search"
          placeholder="Title words, or a key like ENG-12"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setAt(Math.min(at + 1, rows.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(at - 1, 0)); }
            if (e.key === "Enter") { e.preventDefault(); go(rows[at]); }
          }}
        />
      </div>
      <ul className="mt-2.5 min-h-20 space-y-0.5">
        {rows.map((i, n) => (
          <li key={i.id}>
            <button
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13.5px] transition-colors ${n === at ? "bg-[var(--fy-soft)]" : ""}`}
              onPointerMove={() => setAt(n)}
              onClick={() => go(i)}
            >
              <StatusIcon status={i.status} />
              <span className="w-16 shrink-0 text-xs font-medium text-[var(--fy-faint)] tabular-nums">{i.teamKey}-{i.number}</span>
              <span className="truncate font-medium">{i.title}</span>
            </button>
          </li>
        ))}
      </ul>
      {q.trim() && found.q === q && !rows.length ? (
        <p role="status" className="px-2 text-[var(--fy-faint)]">
          {found.failed ? "Search is not responding. Try again." : "No issues match."}
        </p>
      ) : null}
    </Dialog>
  );
}
