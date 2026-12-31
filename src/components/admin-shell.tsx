"use client";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  BarChart3,
  History,
  LayoutDashboard,
  LogOut,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Tag,
  Users,
  UsersRound,
} from "lucide-react";
import { signOut } from "@/app/actions";
import { FastLink } from "./fast-link";
import { E_OUT, FernlyMark, PastelAvatar } from "./fernly";
import { useTheme } from "./theme-provider";

const ADMIN_ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/users", label: "People", icon: Users },
  { href: "/admin/teams", label: "Teams", icon: UsersRound },
  { href: "/admin/team-performance", label: "Performance", icon: BarChart3 },
  { href: "/admin/labels", label: "Labels", icon: Tag },
  { href: "/admin/audit", label: "Audit log", icon: History },
] as const;

export function AdminShell({
  user,
  children,
}: {
  user: { name: string; email: string; avatarUrl?: string | null };
  children: React.ReactNode;
}) {
  const path = usePathname();
  const { theme, toggleTheme } = useTheme();
  const dark = theme === "dark";
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);

  const linkCls = (active: boolean) =>
    `fy-focus-in relative flex h-10 w-full items-center gap-3 overflow-hidden rounded-lg px-[11px] text-left text-[14.5px] transition-colors duration-150 ${
      active
        ? "bg-[var(--fy-soft)] font-semibold text-[var(--fy-fg)]"
        : "text-[var(--fy-muted-fg)] hover:bg-[var(--fy-card)] hover:text-[var(--fy-fg)]"
    }`;

  const labelStyle = {
    opacity: open ? 1 : 0,
    width: open ? "auto" : 0,
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-dvh w-full bg-[var(--fy-sidebar)] lg:h-dvh lg:overflow-hidden">
        <motion.aside
          aria-label="Admin navigation"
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
              href="/admin"
              title="Trackmate Admin"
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

            <nav aria-label="Console" className="mt-6">
              <ul className="space-y-1">
                {ADMIN_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const on = path === item.href;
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
                        <Icon className={`h-5 w-5 shrink-0 ${on ? "text-[var(--fy-mark)]" : ""}`} strokeWidth={1.85} />
                        <motion.span
                          initial={false}
                          animate={labelStyle}
                          transition={{ duration: reduce ? 0 : 0.16, ease: E_OUT }}
                          className="overflow-hidden whitespace-nowrap"
                        >
                          {item.label}
                        </motion.span>
                      </FastLink>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <nav aria-label="Workspace" className="mt-3 border-t border-[var(--fy-border)] pt-3">
              <ul className="space-y-1">
                <li>
                  <FastLink shell href="/" title={open ? undefined : "Open workspace"} aria-label="Open workspace" className={linkCls(false)}>
                    <ArrowLeft className="h-5 w-5 shrink-0" strokeWidth={1.85} />
                    <motion.span
                      initial={false}
                      animate={labelStyle}
                      transition={{ duration: reduce ? 0 : 0.16, ease: E_OUT }}
                      className="overflow-hidden whitespace-nowrap"
                    >
                      Open workspace
                    </motion.span>
                  </FastLink>
                </li>
                <li>
                  <FastLink shell href="/settings" title={open ? undefined : "Settings"} aria-label="Settings" className={linkCls(false)}>
                    <Settings className="h-5 w-5 shrink-0" strokeWidth={1.85} />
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
                    <button type="submit" title={open ? undefined : "Sign out"} aria-label="Sign out" className={linkCls(false)}>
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

        <div className="flex min-w-0 flex-1 flex-col bg-[var(--fy-bg)] lg:mt-2 lg:min-h-0 lg:rounded-tl-2xl lg:border-l lg:border-t lg:border-[var(--fy-border)]">
          <header className="flex h-14 flex-none flex-wrap items-center gap-2.5 border-b border-[var(--fy-border)] px-4 sm:gap-3 sm:px-6">
            <FastLink href="/admin" className="flex items-center gap-2 lg:hidden">
              <FernlyMark className="h-7 w-7" />
              <span className="text-[16px] font-semibold tracking-[-0.02em]">Admin</span>
            </FastLink>

            <span className="hidden items-center gap-1.5 rounded-md bg-[var(--fy-soft)] px-2.5 py-1 text-[13px] font-semibold text-[var(--fy-text)] lg:inline-flex">
              <ShieldCheck className="h-4 w-4" />
              Admin Console
            </span>

            <div className="ml-auto flex items-center gap-2">
              <FastLink href="/" className="btn fy-ghost hidden h-9 px-3.5 text-[13.5px] sm:inline-flex lg:hidden">
                Workspace
              </FastLink>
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
            </div>
          </header>

          {/* Compact mobile nav bar for admin sections */}
          <nav aria-label="Admin sections" className="fy-noscroll flex gap-1.5 overflow-x-auto border-b border-[var(--fy-border)] px-4 py-2 lg:hidden">
            {ADMIN_ITEMS.map((item) => {
              const on = path === item.href;
              return (
                <FastLink
                  key={item.href}
                  href={item.href}
                  aria-current={on ? "page" : undefined}
                  className={`flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13.5px] font-medium transition-colors ${
                    on
                      ? "fy-primary text-white"
                      : "bg-[var(--fy-card)] text-[var(--fy-muted-fg)] shadow-[inset_0_0_0_1px_var(--fy-border)]"
                  }`}
                >
                  {item.label}
                </FastLink>
              );
            })}
          </nav>

          <main className="fy-scroll min-w-0 flex-1 px-4 pb-8 pt-5 sm:px-6 lg:min-h-0 lg:overflow-y-auto lg:pb-6">
            {children}
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}
