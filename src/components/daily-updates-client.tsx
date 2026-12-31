"use client";
import { useMemo, useState, useTransition } from "react";
import { motion } from "motion/react";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Flame, Palmtree, Trash2 } from "lucide-react";
import { deleteDailyUpdate, saveDailyUpdate } from "@/app/actions";
import {
  buildMonthDays,
  formatDateKey,
  isWeekendDate,
  monthLabel,
  type NoteColor,
} from "@/lib/daily-dates";
import type { DailyUpdateEntry } from "@/lib/services/daily-updates";
import { NOTE_COLORS, TearOffCalendar, type CalendarNotes } from "./ui/tear-off-calendar";
import { useToast } from "./toast";
import { viewV, ViewHead } from "./fernly";

const COLOR_OPTIONS: NoteColor[] = ["yellow", "pink", "mint", "sky"];

function shiftDateKey(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function readableDate(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

function summarizeNote(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (trimmed.length <= 76) return trimmed;
  return `${trimmed.slice(0, 73)}…`;
}

export function DailyUpdatesClient({
  initialUpdates,
  todayKey,
  accentColor,
}: {
  initialUpdates: DailyUpdateEntry[];
  todayKey: string;
  accentColor?: string;
}) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [updates, setUpdates] = useState<DailyUpdateEntry[]>(initialUpdates);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [viewMonth, setViewMonth] = useState<string>(todayKey.slice(0, 7));

  const byDate = useMemo(() => {
    const map = new Map<string, DailyUpdateEntry>();
    for (const u of updates) map.set(u.workDate, u);
    return map;
  }, [updates]);

  const initialFor = (dateKey: string) => {
    const existing = byDate.get(dateKey);
    if (existing) {
      return {
        status: existing.status,
        content: existing.content,
        blockers: existing.blockers,
        noteColor: existing.noteColor,
      };
    }
    return {
      status: "work" as const,
      content: "",
      blockers: "",
      noteColor: "yellow" as NoteColor,
    };
  };

  const [draft, setDraft] = useState(() => initialFor(todayKey));

  const selectDate = (dateKey: string) => {
    setSelectedDate(dateKey);
    setViewMonth(dateKey.slice(0, 7));
    setDraft(initialFor(dateKey));
  };

  const existing = byDate.get(selectedDate);
  const isWeekend = isWeekendDate(selectedDate);

  // Sync sticky notes on the tear-off pad with saved work updates & explicit leaves.
  const calendarNotes: CalendarNotes = useMemo(() => {
    const map: CalendarNotes = {};
    for (const u of updates) {
      if (u.status === "work") {
        map[u.workDate] = { text: summarizeNote(u.content), color: u.noteColor };
      } else if (u.content.trim()) {
        map[u.workDate] = { text: `Leave: ${summarizeNote(u.content)}`, color: "pink" };
      }
    }
    return map;
  }, [updates]);

  const workDates = useMemo(() => {
    const out: Record<string, boolean> = {};
    for (const u of updates) {
      if (u.status === "work") out[u.workDate] = true;
    }
    return out;
  }, [updates]);

  const leaveDates = useMemo(() => {
    const out: Record<string, string | undefined> = {};
    for (const u of updates) {
      if (u.status === "leave") out[u.workDate] = u.content.trim() || "Leave";
    }
    return out;
  }, [updates]);

  const monthStats = useMemo(() => {
    const { days } = buildMonthDays(viewMonth);
    let logged = 0;
    let explicitLeave = 0;
    for (const d of days) {
      const u = byDate.get(d.date);
      if (u?.status === "work") logged += 1;
      else if (u?.status === "leave") explicitLeave += 1;
    }
    let streak = 0;
    let cursor = todayKey;
    for (let i = 0; i < 90; i++) {
      const u = byDate.get(cursor);
      const wknd = isWeekendDate(cursor);
      if (u?.status === "work") {
        streak += 1;
      } else if (u?.status === "leave" || (wknd && !u) || cursor === todayKey) {
        // Skip explicit leave, non-working weekends, and allow today not yet logged.
      } else {
        break;
      }
      cursor = shiftDateKey(cursor, -1);
    }
    return { logged, leaveTotal: explicitLeave, explicitLeave, streak };
  }, [viewMonth, byDate, todayKey]);

  const monthEntries = useMemo(
    () =>
      updates
        .filter((u) => u.workDate.startsWith(`${viewMonth}-`))
        .sort((a, b) => b.workDate.localeCompare(a.workDate)),
    [updates, viewMonth],
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveDailyUpdate({
        workDate: selectedDate,
        status: draft.status,
        content: draft.content,
        blockers: draft.status === "work" ? draft.blockers : "",
        noteColor: draft.noteColor,
      });
      if (!res.ok) {
        toast(res.error, true);
        return;
      }
      setUpdates((prev) => {
        const next = prev.filter((u) => u.workDate !== res.data.workDate);
        next.push(res.data);
        return next.sort((a, b) => b.workDate.localeCompare(a.workDate));
      });
      toast(res.data.status === "leave" ? `Marked ${selectedDate} as leave` : `Saved work update for ${selectedDate}`);
    });
  };

  const handleDelete = () => {
    if (!existing) return;
    startTransition(async () => {
      const res = await deleteDailyUpdate(selectedDate);
      if (!res.ok) {
        toast(res.error, true);
        return;
      }
      setUpdates((prev) => prev.filter((u) => u.workDate !== selectedDate));
      setDraft({
        status: "work",
        content: "",
        blockers: "",
        noteColor: "yellow",
      });
      toast(`Cleared entry for ${selectedDate}`);
    });
  };

  // Sync calendar quick sticky-note pin back into DB so both surfaces stay consistent.
  const handleQuickNotesChange = (nextNotes: CalendarNotes) => {
    const entry = nextNotes[selectedDate];
    if (!entry) {
      if (existing) handleDelete();
      return;
    }
    const text = entry.text.trim();
    if (!text) return;
    startTransition(async () => {
      const res = await saveDailyUpdate({
        workDate: selectedDate,
        status: draft.status,
        content: text,
        blockers: draft.blockers,
        noteColor: entry.color ?? draft.noteColor,
      });
      if (!res.ok) {
        toast(res.error, true);
        return;
      }
      setUpdates((prev) => {
        const next = prev.filter((u) => u.workDate !== res.data.workDate);
        next.push(res.data);
        return next.sort((a, b) => b.workDate.localeCompare(a.workDate));
      });
      setDraft({
        status: res.data.status,
        content: res.data.content,
        blockers: res.data.blockers,
        noteColor: res.data.noteColor,
      });
      toast(`Pinned update for ${selectedDate}`);
    });
  };

  const todayDate = useMemo(() => {
    const [y, m, d] = todayKey.split("-").map(Number);
    return new Date(y, m - 1, d);
  }, [todayKey]);

  return (
    <motion.div variants={viewV} initial="hidden" animate="show" className="space-y-6">
      <ViewHead
        title="Daily updates"
        sub="Log what you shipped each day. Leave is only shown for days you mark as leave."
        id="tm-h-daily-updates"
      >
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--fy-card)] px-3 py-1.5 font-medium shadow-[inset_0_0_0_1px_var(--fy-border)]">
            <CalendarDays className="size-3.5 text-[var(--fy-mark)]" />
            <span className="tabular-nums">{monthStats.logged}</span> logged
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--fy-card)] px-3 py-1.5 font-medium shadow-[inset_0_0_0_1px_var(--fy-border)]">
            <Palmtree className="size-3.5 text-amber-500" />
            <span className="tabular-nums">{monthStats.leaveTotal}</span> leave
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--fy-card)] px-3 py-1.5 font-medium shadow-[inset_0_0_0_1px_var(--fy-border)]">
            <Flame className="size-3.5 text-orange-500" />
            <span className="tabular-nums">{monthStats.streak}d</span> streak
          </span>
        </div>
      </ViewHead>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(340px,0.9fr)]">
        {/* Tear-Off Calendar */}
        <div className="min-w-0 space-y-2.5">
          <TearOffCalendar
            today={todayDate}
            defaultMonth={todayDate}
            selectedDate={selectedDate}
            onSelectDate={selectDate}
            notes={calendarNotes}
            onNotesChange={handleQuickNotesChange}
            workDates={workDates}
            leaveDates={leaveDates}
            defaultLeaveWeekends={false}
            zoomOnDayClick={false}
            loadNoteFont={false}
            accent={accentColor || "#16a34a"}
            onMonthChange={(m) => setViewMonth(formatDateKey(m).slice(0, 7))}
          />
          <p className="text-[12.5px] text-[var(--fy-faint)]">
            Click any day to open its daily update editor. Drag the sheet edge to tear into the next month, or click “Pin quick note” for a sticky note.
          </p>
        </div>

        {/* Daily Work Update Textarea Panel */}
        <section className="panel flex flex-col p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--fy-border)] pb-4">
            <div className="min-w-0">
              <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--fy-faint)]">
                {selectedDate}
              </p>
              <h2 className="mt-0.5 text-[18px] font-semibold tracking-[-0.02em]">
                {readableDate(selectedDate)}
              </h2>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous day"
                onClick={() => selectDate(shiftDateKey(selectedDate, -1))}
                className="fy-focus grid size-8 place-items-center rounded-lg border border-[var(--fy-border)] hover:bg-[var(--fy-muted)]"
              >
                <ChevronLeft className="size-4" />
              </button>
              {selectedDate !== todayKey ? (
                <button
                  type="button"
                  onClick={() => selectDate(todayKey)}
                  className="btn fy-ghost h-8 px-2.5 text-[12px]"
                >
                  Today
                </button>
              ) : null}
              <button
                type="button"
                aria-label="Next day"
                onClick={() => selectDate(shiftDateKey(selectedDate, 1))}
                className="fy-focus grid size-8 place-items-center rounded-lg border border-[var(--fy-border)] hover:bg-[var(--fy-muted)]"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>

          <form onSubmit={handleSave} className="mt-4 flex flex-1 flex-col gap-4">
            <div>
              <span className="label">Day status</span>
              <div className="mt-1.5 inline-flex rounded-lg border border-[var(--fy-border)] bg-[var(--fy-muted)] p-1">
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, status: "work" }))}
                  className={`fy-focus rounded-md px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                    draft.status === "work"
                      ? "bg-[var(--fy-card)] text-[var(--fy-fg)] shadow-sm"
                      : "text-[var(--fy-muted-fg)] hover:text-[var(--fy-fg)]"
                  }`}
                >
                  Work update
                </button>
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, status: "leave" }))}
                  className={`fy-focus rounded-md px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                    draft.status === "leave"
                      ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                      : "text-[var(--fy-muted-fg)] hover:text-[var(--fy-fg)]"
                  }`}
                >
                  Leave
                </button>
              </div>
              {isWeekend && !existing ? (
                <p className="mt-2 rounded-lg bg-[var(--fy-muted)] px-3 py-2 text-[12.5px] text-[var(--fy-muted-fg)]">
                  Weekend — no update required unless you worked or want to mark leave.
                </p>
              ) : null}
            </div>

            <div className="flex flex-1 flex-col">
              <label htmlFor="daily-content" className="label">
                {draft.status === "work" ? "What did you work on today?" : "Leave reason (optional)"}
              </label>
              <textarea
                id="daily-content"
                rows={7}
                required={draft.status === "work"}
                value={draft.content}
                onChange={(e) => setDraft((d) => ({ ...d, content: e.target.value }))}
                placeholder={
                  draft.status === "work"
                    ? "List completed tasks, PRs, reviews, bugs fixed, and progress made…"
                    : "Optional note (e.g. Weekend off, Sick leave, Casual leave, Holiday)…"
                }
                className="input mt-1.5 min-h-[168px] flex-1 resize-y p-3 text-[14px] leading-relaxed"
              />
            </div>

            {draft.status === "work" ? (
              <>
                <div>
                  <label htmlFor="daily-blockers" className="label">
                    Blockers / plan for next day (optional)
                  </label>
                  <textarea
                    id="daily-blockers"
                    rows={2}
                    value={draft.blockers}
                    onChange={(e) => setDraft((d) => ({ ...d, blockers: e.target.value }))}
                    placeholder="Any dependencies, risks, or next steps…"
                    className="input mt-1.5 resize-y p-2.5 text-[13.5px] leading-relaxed"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-[12.5px] font-medium text-[var(--fy-muted-fg)]">Calendar sticky color</span>
                  <div className="flex items-center gap-2" role="group" aria-label="Calendar note color">
                    {COLOR_OPTIONS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={c}
                        aria-pressed={draft.noteColor === c}
                        onClick={() => setDraft((d) => ({ ...d, noteColor: c }))}
                        style={{ background: `linear-gradient(165deg, ${NOTE_COLORS[c][0]}, ${NOTE_COLORS[c][1]})` }}
                        className={`fy-focus size-6 rounded-full transition-transform ${
                          draft.noteColor === c ? "scale-110 ring-2 ring-[var(--fy-fg)] ring-offset-2 ring-offset-[var(--fy-card)]" : "opacity-80 hover:scale-105"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--fy-border)] pt-4">
              {existing ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={handleDelete}
                  className="btn fy-ghost h-9 px-3 text-[13px] text-[var(--fy-rose)]"
                >
                  <Trash2 className="size-3.5" />
                  Clear
                </button>
              ) : (
                <span className="text-[12px] text-[var(--fy-faint)]">
                  {isWeekend ? "Weekend (optional)" : "Not saved yet"}
                </span>
              )}

              <button type="submit" disabled={pending} className="btn btn-primary h-9 px-4 text-[13.5px]">
                <Check className="size-4" strokeWidth={2.5} />
                {pending ? "Saving…" : existing ? "Update entry" : "Save update"}
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Month log history */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em]">
            Entries in {monthLabel(viewMonth)}
          </h2>
          <span className="text-[12.5px] text-[var(--fy-faint)] tabular-nums">
            {monthEntries.length} saved {monthEntries.length === 1 ? "entry" : "entries"}
          </span>
        </div>

        {monthEntries.length === 0 ? (
          <div className="panel p-6 text-center text-[14px] text-[var(--fy-muted-fg)]">
            No saved updates for {monthLabel(viewMonth)} yet. Pick a date on the calendar and save your first daily log.
          </div>
        ) : (
          <ul className="panel divide-y divide-[var(--fy-border)] overflow-hidden">
            {monthEntries.map((u) => (
              <li key={u.id}>
                <button
                  type="button"
                  onClick={() => selectDate(u.workDate)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--fy-muted)]/60 ${
                    selectedDate === u.workDate ? "bg-[var(--fy-soft)]/45" : ""
                  }`}
                >
                  <span
                    className={`mt-0.5 shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase ${
                      u.status === "work"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {u.status === "work" ? "Work" : "Leave"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-semibold text-[var(--fy-fg)]">{readableDate(u.workDate)}</p>
                    <p className="mt-0.5 line-clamp-2 whitespace-pre-wrap text-[13px] text-[var(--fy-muted-fg)]">
                      {u.content || (u.status === "leave" ? "Marked as leave" : "")}
                    </p>
                    {u.blockers ? (
                      <p className="mt-1 truncate text-[12px] text-[var(--fy-faint)]">
                        Blockers: {u.blockers}
                      </p>
                    ) : null}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </motion.div>
  );
}
