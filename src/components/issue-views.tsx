"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { memo, startTransition, useCallback, useOptimistic, useState, useTransition } from "react";
import { motion } from "motion/react";
import { Plus, Search } from "lucide-react";
import { updateIssue } from "@/app/actions";
import { OPEN_STATUSES, PAGE_SIZE, PRIORITIES, PRIORITY_LABEL, STATUS_LABEL, type Status } from "@/lib/constants";
import type { Column, IssueRow, TeamMeta } from "@/lib/services/issues";
import { FastLink } from "./fast-link";
import { cardV, Magnetic, Seg, viewV, ViewHead } from "./fernly";
import { StatusIcon } from "./icons";
import { AssigneePicker, PriorityPicker, StatusPicker } from "./pickers";
import { useNewIssue } from "./shell";
import { useRememberMeta } from "./team-meta";
import { useAct } from "./toast";
import { DueDate, LabelChip } from "./ui";

type Patch = { status?: Status; priority?: number; assigneeId?: string | null; sortOrder?: number };
type Change = { id: string; patch: Patch };

const STATUS_DOT: Record<Status, string> = {
  backlog: "var(--fy-hatch)",
  todo: "var(--fy-muted-fg)",
  in_progress: "var(--fy-amber)",
  in_review: "var(--fy-blue)",
  done: "var(--fy-600)",
  canceled: "var(--fy-hatch)",
};

const STATUS_PROG: Record<Status, number> = {
  backlog: 0.08,
  todo: 0.16,
  in_progress: 0.55,
  in_review: 0.85,
  done: 1,
  canceled: 0,
};

function applyChange(columns: Column[], { id, patch }: Change): Column[] {
  const from = columns.find((c) => c.issues.some((i) => i.id === id));
  if (!from) return columns;
  const issue = { ...from.issues.find((i) => i.id === id)!, ...patch };
  return columns.map((c) => {
    const rest = c.issues.filter((i) => i.id !== id);
    const total = c.total - (c === from ? 1 : 0) + (c.status === issue.status ? 1 : 0);
    return c.status === issue.status
      ? { ...c, total, issues: [...rest, issue].sort((a, b) => a.sortOrder - b.sortOrder) }
      : { ...c, total, issues: rest };
  });
}

function useIssueChanges(columns: Column[]) {
  const act = useAct();
  const [shown, apply] = useOptimistic(columns, applyChange);
  const change = useCallback(
    (id: string, patch: Patch) => startTransition(async () => { apply({ id, patch }); await act(updateIssue(id, patch)); }),
    [act, apply],
  );
  return { shown, change };
}
type OnChange = (id: string, patch: Patch) => void;

const isOpen = (s: Status) => OPEN_STATUSES.includes(s);

export function IssueLine({
  issue,
  people,
  onChange,
}: {
  issue: IssueRow;
  people: TeamMeta["people"] | null;
  onChange: OnChange;
}) {
  return (
    <li className="flex items-center gap-2.5 border-b border-[var(--fy-border)] px-3.5 py-2.5 last:border-0 transition-colors hover:bg-[var(--fy-muted)]/60">
      <PriorityPicker value={issue.priority} onChange={(priority) => onChange(issue.id, { priority })} />
      <StatusPicker value={issue.status} onChange={(status) => onChange(issue.id, { status })} />
      <FastLink href={`/issue/${issue.teamKey}-${issue.number}`} className="flex min-h-8 min-w-0 flex-1 items-center gap-3 rounded-md px-1">
        <span className="w-[68px] shrink-0 text-[12.5px] font-semibold text-[var(--fy-faint)] tabular-nums">{issue.teamKey}-{issue.number}</span>
        <span className={`truncate text-[14.5px] font-medium ${issue.status === "done" ? "text-[var(--fy-muted-fg)] line-through decoration-[var(--fy-hatch)]" : ""}`}>
          {issue.title}
        </span>
      </FastLink>
      <span className="hidden shrink-0 gap-1.5 lg:flex">{issue.labels.map((l) => <LabelChip key={l.id} {...l} />)}</span>
      {issue.projectName ? <span className="chip hidden max-w-36 shrink-0 truncate lg:inline-flex">{issue.projectName}</span> : null}
      {issue.dueDate ? <DueDate date={issue.dueDate} open={isOpen(issue.status)} /> : null}
      {people ? (
        <AssigneePicker people={people} name={issue.assigneeName} value={issue.assigneeId} onChange={(assigneeId) => onChange(issue.id, { assigneeId })} />
      ) : null}
    </li>
  );
}

type MyFilter = "all" | "urgent" | "due" | "review";

export function MyIssues({ issues, emptyMsg }: { issues: IssueRow[]; emptyMsg: string }) {
  const act = useAct();
  const newIssue = useNewIssue();
  const [filter, setFilter] = useState<MyFilter>("all");
  const [shown, apply] = useOptimistic(issues, (rows, { id, patch }: Change) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const today = new Date().toLocaleDateString("en-CA");
  const weekOut = new Date(Date.now() + 7 * 86400000).toLocaleDateString("en-CA");

  const filtered = shown.filter((i) => {
    if (filter === "urgent") return i.priority === 1 || i.priority === 2;
    if (filter === "due") return !!i.dueDate && i.dueDate <= weekOut && i.dueDate >= "0000-01-01";
    if (filter === "review") return i.status === "in_review";
    return true;
  });

  const overdueCount = shown.filter((i) => i.dueDate && i.dueDate < today).length;

  return (
    <motion.div variants={viewV} initial="hidden" animate="show">
      <ViewHead
        title="My issues"
        sub={shown.length ? `${shown.length} open${overdueCount ? ` · ${overdueCount} overdue` : ""}, most urgent first.` : emptyMsg}
        id="tm-h-my-issues"
      >
        <Magnetic className="fy-primary" onClick={() => newIssue()}>
          <Plus className="h-4 w-4" />
          New Issue
        </Magnetic>
      </ViewHead>

      {shown.length > 0 ? (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
            <Seg<MyFilter>
              id="tm-my-filter"
              label="Filter my issues"
              value={filter}
              onChange={setFilter}
              options={[
                { id: "all", label: "All open", count: shown.length },
                { id: "urgent", label: "Urgent & High", count: shown.filter((i) => i.priority === 1 || i.priority === 2).length },
                { id: "due", label: "Due soon", count: shown.filter((i) => !!i.dueDate && i.dueDate <= weekOut).length },
                { id: "review", label: "In review", count: shown.filter((i) => i.status === "in_review").length },
              ]}
            />
            <p className="px-1 text-sm text-[var(--fy-muted-fg)]">
              <b className="font-semibold text-[var(--fy-fg)]">{filtered.length}</b> shown
            </p>
          </div>

          <motion.section variants={cardV} className="panel overflow-hidden">
            {filtered.length ? (
              <ul>
                {filtered.map((i) => (
                  <IssueLine
                    key={i.id}
                    issue={i}
                    people={null}
                    onChange={(id, patch) => startTransition(async () => { apply({ id, patch }); await act(updateIssue(id, patch)); })}
                  />
                ))}
              </ul>
            ) : (
              <p className="px-5 py-10 text-center text-[14px] text-[var(--fy-faint)]">No issues match this filter.</p>
            )}
          </motion.section>
        </>
      ) : (
        <motion.div variants={cardV} className="panel p-8 text-center">
          <p className="text-[15px] text-[var(--fy-muted-fg)]">{emptyMsg}</p>
        </motion.div>
      )}
    </motion.div>
  );
}

const FILTERS = ["assignee", "priority", "label", "project", "q"];

function useUrlFilters() {
  const router = useRouter(), path = usePathname(), current = useSearchParams().toString();
  const [pending, start] = useTransition();
  const [chosen, setChosen] = useOptimistic(current);
  const params = new URLSearchParams(chosen);
  const url = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) if (v) next.set(k, v); else next.delete(k);
    return next.toString();
  };
  return {
    params,
    pending,
    set: (changes: Record<string, string>) =>
      start(() => { const next = url(changes); setChosen(next); router.replace(`${path}?${next}`, { scroll: false }); }),
    setView: (view: string) => history.replaceState(null, "", `${path}?${url({ view })}`),
  };
}
type UrlFilters = ReturnType<typeof useUrlFilters>;

export function TeamView({
  columns,
  meta,
  teamId,
  teamName,
  teamColor,
}: {
  columns: Column[];
  meta: TeamMeta;
  teamId: string;
  teamName: string;
  teamColor: string;
}) {
  const filters = useUrlFilters();
  const newIssue = useNewIssue();
  useRememberMeta(teamId, meta);
  const view = filters.params.get("view") === "list" ? "list" : "board";
  const filtered = FILTERS.some((k) => filters.params.get(k));
  const totalCount = columns.reduce((s, c) => s + c.total, 0);
  const empty = totalCount === 0;
  const View = view === "list" ? ListView : BoardView;
  const limit = Number(filters.params.get("limit")) || PAGE_SIZE;

  return (
    <motion.div variants={viewV} initial="hidden" animate="show">
      <ViewHead
        title={teamName}
        sub={`${totalCount} ${totalCount === 1 ? "issue" : "issues"} · Drag cards between columns or switch to List view.`}
        prefix={<span aria-hidden style={{ background: teamColor }} className="size-4 shrink-0 rounded-full ring-4 ring-[var(--fy-card)]" />}
      >
        <Magnetic className="fy-primary" onClick={() => newIssue({ teamId })}>
          <Plus className="h-4 w-4" />
          New Issue
        </Magnetic>
      </ViewHead>

      <div className="mb-3">
        <Toolbar meta={meta} view={view} filters={filters} />
      </div>

      <div aria-busy={filters.pending} className={`transition-opacity ${filters.pending ? "opacity-50" : ""}`}>
        {empty && !filters.pending ? (
          <p className="panel mb-4 px-5 py-8 text-center text-[var(--fy-muted-fg)]">
            {filtered ? "No issues match these filters." : "No issues yet. Press C or click New Issue to create the first one."}
          </p>
        ) : null}
        {(!empty || !filtered) ? (
          <View columns={columns} meta={meta} teamId={teamId} showMore={() => filters.set({ limit: String(limit + PAGE_SIZE) })} />
        ) : null}
      </div>
    </motion.div>
  );
}

function Toolbar({ meta, view, filters }: { meta: TeamMeta; view: "board" | "list"; filters: UrlFilters }) {
  const { params, set, setView } = filters;
  const active = FILTERS.filter((k) => params.get(k));
  const select = (key: string, label: string, options: [string, string][]) => (
    <select
      aria-label={label}
      className={`h-9 max-w-44 rounded-lg bg-[var(--fy-card)] px-3 text-[13.5px] font-medium text-[var(--fy-fg)] shadow-[0_0_0_1px_var(--fy-border),var(--fy-shadow)] outline-none transition-shadow focus-visible:shadow-[0_0_0_2px_var(--fy-600)] ${
        params.get(key) ? "ring-1 ring-[var(--fy-600)]" : ""
      }`}
      value={params.get(key) ?? ""}
      onChange={(e) => set({ [key]: e.target.value, limit: "" })}
    >
      <option value="">{label}</option>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Seg<"board" | "list">
        id="tm-board-view"
        label="Layout"
        value={view}
        onChange={setView}
        options={[
          { id: "board", label: "Board" },
          { id: "list", label: "List" },
        ]}
      />
      <form
        className="relative w-full sm:w-52"
        onSubmit={(e) => { e.preventDefault(); set({ q: String(new FormData(e.currentTarget).get("q")).trim(), limit: "" }); }}
      >
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--fy-faint)]" />
        <input
          key={params.get("q")}
          name="q"
          type="search"
          aria-label="Filter by title"
          placeholder="Filter by title"
          defaultValue={params.get("q") ?? ""}
          className="h-9 w-full rounded-lg bg-[var(--fy-card)] pl-9 pr-3 text-[13.5px] text-[var(--fy-fg)] shadow-[0_0_0_1px_var(--fy-border),var(--fy-shadow)] outline-none placeholder:text-[var(--fy-faint)] focus-visible:shadow-[0_0_0_2px_var(--fy-600)]"
        />
      </form>
      {select("assignee", "Any assignee", [["me", "Assigned to me"], ["none", "Unassigned"], ...meta.people.map((p): [string, string] => [p.id, p.name])])}
      {select("priority", "Any priority", PRIORITIES.map((p) => [String(p), PRIORITY_LABEL[p]]))}
      {select("label", "Any label", meta.labels.map((l) => [l.id, l.name]))}
      {select("project", "Any project", meta.projects.map((p) => [p.id, p.name]))}
      {active.length > 0 ? (
        <button
          className="fy-chip fy-focus inline-flex h-9 items-center rounded-lg px-3 text-[13px] font-medium"
          onClick={() => set(Object.fromEntries([...active, "limit"].map((k) => [k, ""])))}
        >
          Clear filters
        </button>
      ) : null}
    </div>
  );
}

function ShowMore({ column, onClick }: { column: Column; onClick: () => void }) {
  const left = column.total - column.issues.length;
  return left > 0 ? (
    <button className="btn btn-ghost mt-2 w-full text-[13px] text-[var(--fy-muted-fg)]" onClick={onClick}>
      Show more ({left} left)
    </button>
  ) : null;
}

type ViewProps = { columns: Column[]; meta: TeamMeta; teamId: string; showMore: () => void };

function ListView({ columns, meta, teamId, showMore }: ViewProps) {
  const { shown, change } = useIssueChanges(columns);
  const newIssue = useNewIssue();
  return (
    <div className="space-y-3">
      {shown.filter((c) => c.total > 0).map((c) => (
        <motion.section key={c.status} variants={cardV} aria-label={STATUS_LABEL[c.status]} className="panel overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[var(--fy-border)] px-3.5 py-2.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_DOT[c.status] }} />
            <h2 className="text-[14.5px] font-semibold">{STATUS_LABEL[c.status]}</h2>
            <span className="min-w-6 rounded-md bg-[var(--fy-muted)] px-1.5 py-0.5 text-center text-[12px] font-semibold text-[var(--fy-muted-fg)] tabular-nums">
              {c.total}
            </span>
            <button
              className="fy-focus ml-auto grid h-7 w-7 place-items-center rounded-md text-[var(--fy-muted-fg)] hover:bg-[var(--fy-soft)] hover:text-[var(--fy-fg)]"
              aria-label={`New issue in ${STATUS_LABEL[c.status]}`}
              onClick={() => newIssue({ teamId, status: c.status })}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          <ul>{c.issues.map((i) => <IssueLine key={i.id} issue={i} people={meta.people} onChange={change} />)}</ul>
          <ShowMore column={c} onClick={showMore} />
        </motion.section>
      ))}
    </div>
  );
}

const CardBody = memo(function CardBody({
  issue: i,
  people,
  change,
}: {
  issue: IssueRow;
  people: TeamMeta["people"];
  change: OnChange;
}) {
  const prog = STATUS_PROG[i.status];
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        {i.labels.slice(0, 2).map((l) => <LabelChip key={l.id} {...l} />)}
        <span className="ml-auto flex items-center gap-1">
          <PriorityPicker value={i.priority} onChange={(priority) => change(i.id, { priority })} />
          <StatusPicker value={i.status} onChange={(status) => change(i.id, { status })} />
        </span>
      </div>

      <FastLink href={`/issue/${i.teamKey}-${i.number}`} draggable={false} className="mt-2 block rounded-md">
        <span className={`line-clamp-3 text-[14.5px] font-semibold leading-[1.35] tracking-[-0.01em] wrap-anywhere ${i.status === "done" ? "text-[var(--fy-muted-fg)] line-through decoration-[var(--fy-hatch)]" : ""}`}>
          {i.title}
        </span>
      </FastLink>

      {i.projectName ? (
        <span className="mt-2 inline-block max-w-full truncate rounded-md bg-[var(--fy-muted)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--fy-muted-fg)]">
          {i.projectName}
        </span>
      ) : null}

      <div aria-hidden="true" className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[var(--fy-muted)]">
        <div
          className="h-full origin-left rounded-full bg-[var(--fy-600)] transition-transform duration-500"
          style={{ transform: `scaleX(${prog})` }}
        />
      </div>

      <div className="mt-2.5 flex items-center gap-2 text-[12.5px] text-[var(--fy-muted-fg)]">
        <span className="font-semibold text-[var(--fy-faint)] tabular-nums">{i.teamKey}-{i.number}</span>
        {i.dueDate ? <DueDate date={i.dueDate} open={isOpen(i.status)} /> : null}
        <span className="ml-auto">
          <AssigneePicker people={people} name={i.assigneeName} value={i.assigneeId} onChange={(assigneeId) => change(i.id, { assigneeId })} />
        </span>
      </div>
    </>
  );
});

function BoardView({ columns, meta, teamId, showMore }: ViewProps) {
  const { shown, change } = useIssueChanges(columns);
  const newIssue = useNewIssue();
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<{ status: Status; before: string | null } | null>(null);

  const drop = (c: Column) => {
    const before = over?.before;
    setDrag(null);
    setOver(null);
    if (!drag || before === drag) return;
    const list = c.issues.filter((i) => i.id !== drag);
    const at = before ? list.findIndex((i) => i.id === before) : list.length;
    const prev = list[at - 1]?.sortOrder, next = list[at]?.sortOrder;
    const sortOrder = prev !== undefined && next !== undefined ? (prev + next) / 2 : prev !== undefined ? prev + 1000 : next !== undefined ? next - 1000 : -Date.now();
    change(drag, { status: c.status, sortOrder });
  };

  return (
    <div className="fy-scroll flex items-start gap-2.5 overflow-x-auto pb-3 scroll-smooth">
      {shown.map((c) => {
        const isOver = over?.status === c.status;
        return (
          <motion.section
            key={c.status}
            variants={cardV}
            aria-label={STATUS_LABEL[c.status]}
            onDragOver={(e) => {
              if (drag) {
                e.preventDefault();
                if (e.target === e.currentTarget || !(e.target as HTMLElement).closest("[data-card]")) {
                  setOver({ status: c.status, before: null });
                }
              }
            }}
            onDrop={(e) => { e.preventDefault(); drop(c); }}
            className={`flex min-h-[380px] w-[284px] shrink-0 flex-col rounded-xl p-3 transition-[background-color,box-shadow] duration-200 ${
              isOver
                ? "bg-[var(--fy-soft)] shadow-[inset_0_0_0_1.5px_var(--fy-400)]"
                : "bg-[color-mix(in_srgb,var(--fy-card)_45%,transparent)] shadow-[inset_0_0_0_1px_var(--fy-border)]"
            }`}
          >
            <div className="flex items-center gap-2 px-1 pb-2.5 pt-0.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_DOT[c.status] }} />
              <h2 className="text-[14.5px] font-semibold">{STATUS_LABEL[c.status]}</h2>
              <span className="min-w-6 rounded-md bg-[var(--fy-card)] px-1.5 py-0.5 text-center text-[12px] font-semibold shadow-[inset_0_0_0_1px_var(--fy-border)] tabular-nums">
                {c.total}
              </span>
              <button
                className="fy-focus ml-auto grid h-6 w-6 place-items-center rounded-md text-[var(--fy-muted-fg)] hover:bg-[var(--fy-card)] hover:text-[var(--fy-fg)]"
                aria-label={`New issue in ${STATUS_LABEL[c.status]}`}
                onClick={() => newIssue({ teamId, status: c.status })}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <ul className="min-h-14 flex-1 space-y-2">
              {c.issues.map((i) => (
                <li
                  key={i.id}
                  data-card
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", `${i.teamKey}-${i.number}`);
                    setDrag(i.id);
                  }}
                  onDragEnd={() => { setDrag(null); setOver(null); }}
                  onDragOver={(e) => {
                    if (!drag) return;
                    e.preventDefault();
                    e.stopPropagation();
                    const r = e.currentTarget.getBoundingClientRect();
                    const rest = c.issues.filter((x) => x.id !== drag || x.id === i.id);
                    const before = e.clientY < r.top + r.height / 2 ? i.id : rest[rest.indexOf(i) + 1]?.id ?? null;
                    if (over?.status !== c.status || over.before !== before) setOver({ status: c.status, before });
                  }}
                  className={`cursor-grab rounded-lg bg-[var(--fy-card)] px-3 py-2.5 shadow-[0_0_0_1px_var(--fy-border),var(--fy-shadow)] transition-shadow active:cursor-grabbing ${
                    drag === i.id ? "opacity-45 shadow-[inset_0_0_0_1.5px_var(--fy-400)]" : ""
                  } ${drag && over?.before === i.id ? "shadow-[0_-2px_0_var(--fy-600),var(--fy-shadow)]" : ""}`}
                >
                  <CardBody issue={i} people={meta.people} change={change} />
                </li>
              ))}
              {c.issues.length === 0 ? (
                <li className="rounded-lg px-3 py-5 text-center text-[12.5px] text-[var(--fy-faint)] shadow-[inset_0_0_0_1px_var(--fy-border)]">
                  Drop an issue here
                </li>
              ) : null}
            </ul>
            <ShowMore column={c} onClick={showMore} />
          </motion.section>
        );
      })}
    </div>
  );
}
