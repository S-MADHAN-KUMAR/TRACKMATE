"use client";
import { useState } from "react";
import { motion } from "motion/react";
import { ArrowUpRight, Pencil, Plus } from "lucide-react";
import { deleteProject, saveProject } from "@/app/actions";
import { PROJECT_STATUSES, PROJECT_STATUS_LABEL, type ProjectStatus } from "@/lib/constants";
import type { listProjects } from "@/lib/services/projects";
import { FastLink } from "./fast-link";
import { cardV, Magnetic, viewV, ViewHead } from "./fernly";
import { useAct } from "./toast";
import { Dialog, DueDate, Field, Form } from "./ui";

type Project = Awaited<ReturnType<typeof listProjects>>[number];

const STATUS_PILL: Record<ProjectStatus, string> = {
  planned: "text-[var(--fy-muted-fg)] bg-[var(--fy-muted)]",
  active: "text-[var(--fy-amber)] bg-[var(--fy-amber-bg)]",
  paused: "text-[var(--fy-rose)] bg-[var(--fy-rose-bg)]",
  completed: "text-[var(--fy-text)] bg-[var(--fy-soft)]",
};

export function Projects({
  projects,
  teams,
  isAdmin,
}: {
  projects: Project[];
  teams: { id: string; name: string }[];
  isAdmin: boolean;
}) {
  const act = useAct();
  const [editing, setEditing] = useState<Project | "new" | null>(null);
  const p = editing === "new" ? null : editing;

  return (
    <motion.div variants={viewV} initial="hidden" animate="show">
      <ViewHead
        title="Projects"
        sub={projects.length ? `${projects.length} ${projects.length === 1 ? "project" : "projects"} across your workspace.` : "Group related issues to track milestones and deadlines."}
        id="tm-h-projects"
      >
        {teams.length > 0 ? (
          <Magnetic className="fy-primary" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" />
            New Project
          </Magnetic>
        ) : null}
      </ViewHead>

      {projects.length ? (
        <ul className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {projects.map((x, idx) => {
            const pct = x.total ? Math.round((x.done / x.total) * 100) : 0;
            return (
              <motion.li
                key={x.id}
                variants={cardV}
                whileHover={{ y: -2, transition: { duration: 0.25 } }}
                className="panel flex flex-col p-5"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <span aria-hidden="true" className={`fy-pico fy-pico-${idx % 6} h-9 w-9`} />
                  <div className="flex items-center gap-1.5">
                    <span className={`rounded-md px-2 py-0.5 text-[11.5px] font-medium shadow-[inset_0_0_0_1px_currentColor] ${STATUS_PILL[x.status]}`}>
                      {PROJECT_STATUS_LABEL[x.status]}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditing(x)}
                      aria-label={`Edit ${x.name}`}
                      className="fy-focus grid h-8 w-8 place-items-center rounded-lg text-[var(--fy-muted-fg)] hover:bg-[var(--fy-muted)] hover:text-[var(--fy-fg)]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <FastLink href={`/team/${x.teamKey}?project=${x.id}&view=list`} className="group mt-3.5 inline-flex items-center gap-1.5">
                  <h2 className="truncate text-[17px] font-semibold tracking-[-0.02em] group-hover:text-[var(--fy-text)]">{x.name}</h2>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--fy-faint)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--fy-text)]" />
                </FastLink>

                <p className="mt-1 line-clamp-2 text-[13.5px] text-[var(--fy-muted-fg)]">
                  {x.description || `Tracked in ${x.teamName}`}
                </p>

                <div className="mt-auto pt-4">
                  <div className="mb-1.5 flex items-center justify-between text-[12.5px] text-[var(--fy-muted-fg)]">
                    <span className="font-semibold text-[var(--fy-fg)]">{pct}%</span>
                    <span className="tabular-nums">{x.done} of {x.total} done</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`${x.name} progress`}
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-1.5 overflow-hidden rounded-full bg-[var(--fy-muted)]"
                  >
                    <div
                      className="h-full origin-left rounded-full bg-[var(--fy-700)] transition-transform duration-500"
                      style={{ transform: `scaleX(${pct / 100})` }}
                    />
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="chip">{x.teamName}</span>
                    {x.targetDate ? <DueDate date={x.targetDate} open={x.status !== "completed"} /> : <span className="text-[var(--fy-faint)]">No target date</span>}
                  </div>
                </div>
              </motion.li>
            );
          })}
        </ul>
      ) : (
        <motion.div variants={cardV} className="panel p-8 text-center">
          <p className="text-[15px] text-[var(--fy-muted-fg)]">
            {teams.length
              ? "Group related issues into a project to follow progress toward a goal or date."
              : "You need to be in a team before you can create projects."}
          </p>
        </motion.div>
      )}

      {editing ? (
        <Dialog title={p ? "Edit project" : "New project"} onClose={() => setEditing(null)}>
          <Form
            submit={p ? "Save changes" : "Create project"}
            onSubmit={async (d) => {
              const ok = await act(
                saveProject(p?.id ?? null, {
                  teamId: p?.teamId ?? String(d.get("teamId")),
                  name: String(d.get("name")),
                  description: String(d.get("description")),
                  status: String(d.get("status")) as ProjectStatus,
                  targetDate: String(d.get("targetDate")) || null,
                }),
                p ? "Project saved" : "Project created",
              );
              if (ok) setEditing(null);
            }}
            footer={
              p && isAdmin ? (
                <button
                  type="button"
                  className="btn btn-danger mr-auto"
                  onClick={async () => {
                    if (confirm(`Delete “${p.name}”? Its issues are kept.`) && (await act(deleteProject(p.id), "Project deleted"))) {
                      setEditing(null);
                    }
                  }}
                >
                  Delete
                </button>
              ) : null
            }
          >
            <Field label="Name" name="name" required maxLength={80} defaultValue={p?.name} autoFocus />
            {!p ? (
              <div>
                <label className="label" htmlFor="pteam">Team</label>
                <select id="pteam" name="teamId" className="input">
                  {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
            ) : null}
            <div>
              <label className="label" htmlFor="pdesc">Description</label>
              <textarea id="pdesc" name="description" rows={3} className="input" defaultValue={p?.description} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="pstatus">Status</label>
                <select id="pstatus" name="status" className="input" defaultValue={p?.status ?? "planned"}>
                  {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{PROJECT_STATUS_LABEL[s]}</option>)}
                </select>
              </div>
              <Field label="Target date" name="targetDate" type="date" defaultValue={p?.targetDate ?? ""} />
            </div>
          </Form>
        </Dialog>
      ) : null}
    </motion.div>
  );
}
