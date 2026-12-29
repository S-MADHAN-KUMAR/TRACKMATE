"use client";
import { useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, LockKeyhole, Moon, Palette, Sun, UserRound, type LucideIcon } from "lucide-react";
import { ACCENTS, type Theme } from "@/lib/theme";
import { ProfileForm } from "./admin";
import { ChangePasswordForm } from "./auth-forms";
import { Card, E_IN, E_OUT, viewV, ViewHead } from "./fernly";
import { Avatar } from "./icons";
import { useTheme } from "./theme-provider";
import { useToast } from "./toast";

type SetTab = "profile" | "security" | "look";

const SET_TABS: { id: SetTab; label: string; icon: LucideIcon }[] = [
  { id: "profile", label: "Profile", icon: UserRound },
  { id: "security", label: "Security", icon: LockKeyhole },
  { id: "look", label: "Appearance", icon: Palette },
];

export function SettingsClient({
  user,
}: {
  user: { name: string; username: string; email: string };
}) {
  const [tab, setTab] = useState<SetTab>("profile");
  const { theme, setTheme, accent, setAccent } = useTheme();
  const toast = useToast();
  const uid = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const onTabKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const i = SET_TABS.findIndex((t) => t.id === tab);
    const steps: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    const n = steps[e.key];
    const j = n !== undefined ? (i + n + SET_TABS.length) % SET_TABS.length : e.key === "Home" ? 0 : e.key === "End" ? SET_TABS.length - 1 : -1;
    if (j < 0) return;
    e.preventDefault();
    setTab(SET_TABS[j].id);
    tabRefs.current[j]?.focus();
  };

  return (
    <motion.div variants={viewV} initial="hidden" animate="show">
      <ViewHead title="Settings" sub={`Signed in as @${user.username} · Your profile, security and how Trackmate looks.`} id="tm-h-settings" />

      <div className="fy-set">
        <Card className="!p-1.5 md:self-start" label="Settings sections">
          <div role="tablist" aria-label="Settings sections" onKeyDown={onTabKey} className="grid grid-cols-3 gap-1 md:flex md:flex-col">
            {SET_TABS.map((t, i) => {
              const on = t.id === tab;
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  ref={(el) => { tabRefs.current[i] = el; }}
                  type="button"
                  role="tab"
                  id={`${uid}-tab-${t.id}`}
                  aria-selected={on}
                  aria-controls={`${uid}-pane-${t.id}`}
                  tabIndex={on ? 0 : -1}
                  onClick={() => setTab(t.id)}
                  className={`fy-focus-in relative flex h-10 min-w-0 items-center justify-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 text-[14px] font-medium transition-colors duration-300 sm:px-3.5 md:justify-start ${
                    on ? "text-white" : "text-[var(--fy-muted-fg)] hover:text-[var(--fy-fg)]"
                  }`}
                >
                  {on ? (
                    <motion.span
                      layoutId="fy-set-pill"
                      className="fy-primary absolute inset-0 rounded-lg"
                      transition={{ type: "spring", bounce: 0, duration: 0.4 }}
                    />
                  ) : null}
                  <Icon className="relative hidden h-4 w-4 flex-none sm:block" strokeWidth={1.9} aria-hidden="true" />
                  <span className="relative truncate">{t.label}</span>
                </button>
              );
            })}
          </div>
        </Card>

        <Card className="min-h-[320px] overflow-hidden" label="Settings content">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={tab}
              id={`${uid}-pane-${tab}`}
              role="tabpanel"
              aria-labelledby={`${uid}-tab-${tab}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: E_OUT } }}
              exit={{ opacity: 0, y: -6, transition: { duration: 0.16, ease: E_IN } }}
            >
              {tab === "profile" ? (
                <div>
                  <div className="mb-5 flex items-center gap-3.5">
                    <Avatar name={user.name} size={56} />
                    <div className="min-w-0">
                      <h2 className="text-[18px] font-semibold tracking-[-0.02em]">Profile</h2>
                      <p className="mt-0.5 text-[14px] text-[var(--fy-muted-fg)]">This is how teammates see you across the workspace.</p>
                    </div>
                  </div>
                  <ProfileForm name={user.name} email={user.email} />
                </div>
              ) : tab === "security" ? (
                <div>
                  <h2 className="text-[18px] font-semibold tracking-[-0.02em]">Password & Security</h2>
                  <p className="mb-5 mt-0.5 text-[14px] text-[var(--fy-muted-fg)]">Changing your password signs out all other active devices.</p>
                  <ChangePasswordForm />
                </div>
              ) : (
                <div className="grid gap-6">
                  <div>
                    <h2 className="text-[18px] font-semibold tracking-[-0.02em]">Appearance</h2>
                    <p className="mt-0.5 text-[14px] text-[var(--fy-muted-fg)]">The theme and accent re-tint the whole workspace.</p>
                  </div>

                  <div>
                    <p className="text-[13.5px] font-semibold text-[var(--fy-muted-fg)]">Theme</p>
                    <div role="radiogroup" aria-label="Theme" className="mt-2.5 flex flex-wrap gap-2.5">
                      {([
                        { id: "light" as Theme, label: "Light", icon: Sun },
                        { id: "dark" as Theme, label: "Dark", icon: Moon },
                      ]).map((o) => {
                        const on = theme === o.id;
                        const Icon = o.icon;
                        return (
                          <button
                            key={o.id}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => { setTheme(o.id); toast(`Switched to ${o.label.toLowerCase()} theme`); }}
                            className={`fy-focus inline-flex h-10 items-center gap-2.5 rounded-lg pl-2 pr-3.5 text-[14px] font-medium transition-[background-color,box-shadow,color] duration-200 ${
                              on
                                ? "bg-[var(--fy-soft)] text-[var(--fy-fg)] shadow-[inset_0_0_0_1.5px_var(--fy-600)]"
                                : "bg-[var(--fy-muted)] text-[var(--fy-muted-fg)] shadow-[inset_0_0_0_1px_var(--fy-border)] hover:text-[var(--fy-fg)]"
                            }`}
                          >
                            <span className={`grid h-6.5 w-6.5 place-items-center rounded-md ${on ? "fy-primary" : "bg-[var(--fy-card)]"}`}>
                              <Icon className="h-4 w-4" strokeWidth={2} />
                            </span>
                            {o.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-[13.5px] font-semibold text-[var(--fy-muted-fg)]">Accent</p>
                    <div role="radiogroup" aria-label="Accent color" className="mt-2.5 flex flex-wrap gap-2.5">
                      {ACCENTS.map((a) => {
                        const on = accent.toLowerCase() === a.hex.toLowerCase();
                        return (
                          <button
                            key={a.id}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => { setAccent(a.hex); toast(`Accent set to ${a.label}`); }}
                            className={`fy-focus inline-flex h-10 items-center gap-2.5 rounded-lg pl-2 pr-3.5 text-[14px] font-medium transition-[background-color,box-shadow,color] duration-200 ${
                              on
                                ? "bg-[var(--fy-soft)] text-[var(--fy-fg)] shadow-[inset_0_0_0_1.5px_var(--fy-600)]"
                                : "bg-[var(--fy-muted)] text-[var(--fy-muted-fg)] shadow-[inset_0_0_0_1px_var(--fy-border)] hover:text-[var(--fy-fg)]"
                            }`}
                          >
                            <span className="grid h-6 w-6 place-items-center rounded-md text-white" style={{ background: a.hex }}>
                              {on ? <Check className="h-3.5 w-3.5" strokeWidth={2.6} /> : null}
                            </span>
                            {a.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </Card>
      </div>
    </motion.div>
  );
}
