"use client";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useOptimistic, useRef, useState } from "react";
import { motion } from "motion/react";
import { Trash2 } from "lucide-react";
import { addComment, deleteComment, deleteIssue, markRead, updateIssue } from "@/app/actions";
import type { getIssue, TeamMeta } from "@/lib/services/issues";
import { FastLink } from "./fast-link";
import { cardV, viewV } from "./fernly";
import { AdminBadge, Avatar, Dot } from "./icons";
import { AssigneePicker, LabelPicker, PriorityPicker, ProjectPicker, StatusPicker } from "./pickers";
import { useRememberMeta } from "./team-meta";
import { useAct } from "./toast";
import { Ago, Dialog, Form } from "./ui";

type Data = Awaited<ReturnType<typeof getIssue>>;
type Patch = Parameters<typeof updateIssue>[1];
type Change = { patch: Patch } | { comment: Data["comments"][number] } | { removed: string };

export function IssueDetail({
  data,
  meta,
  me,
}: {
  data: Data;
  meta: TeamMeta;
  me: { id: string; role: string; name: string; avatarUrl?: string | null };
}) {
  const act = useAct();
  const [{ issue, team, comments, activity, unread }, apply] = useOptimistic(data, (d, change: Change): Data => {
    if ("comment" in change) return { ...d, comments: [...d.comments, change.comment] };
    if ("removed" in change) return { ...d, comments: d.comments.filter((c) => c.id !== change.removed) };
    const { labelIds, ...fields } = change.patch;
    return {
      ...d,
      issue: {
        ...d.issue,
        ...fields,
        labels: labelIds ? meta.labels.filter((l) => labelIds.includes(l.id)) : d.issue.labels,
      },
    };
  });
  const router = useRouter();
  useRememberMeta(team.id, meta);
  const [confirming, setConfirming] = useState(false);

  const save = (patch: Patch) => startTransition(async () => { apply({ patch }); await act(updateIssue(issue.id, patch)); });
  const remove = (id: string) => startTransition(async () => { apply({ removed: id }); await act(deleteComment(id), "Comment deleted"); });
  const comment = (body: string, failed: () => void) =>
    startTransition(async () => {
      apply({ comment: { id: crypto.randomUUID(), body, createdAt: new Date(), authorId: me.id, authorName: me.name, authorAvatarUrl: me.avatarUrl ?? null, authorRole: me.role === "admin" ? "admin" : "member" } });
      if (!(await act(addComment(issue.id, body)))) failed();
    });

  useEffect(() => { if (unread) void markRead(issue.id); }, [unread, issue.id]);

  const feed = [
    ...activity.map((a) => ({ kind: "activity" as const, at: a.createdAt, ...a })),
    ...comments.map((c) => ({ kind: "comment" as const, at: c.createdAt, ...c })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());

  const row = (label: string, control: React.ReactNode) => (
    <div className="grid grid-cols-[5.5rem_1fr] items-center gap-2 py-1.5">
      <span className="text-[13.5px] font-medium text-[var(--fy-muted-fg)]">{label}</span>
      <div className="min-w-0">{control}</div>
    </div>
  );

  return (
    <motion.div variants={viewV} initial="hidden" animate="show" className="w-full">
      <nav aria-label="Breadcrumb" className="mb-3.5 inline-flex items-center gap-2 rounded-lg bg-[var(--fy-card)] px-3 py-1.5 text-[13.5px] text-[var(--fy-muted-fg)] shadow-[0_0_0_1px_var(--fy-border),var(--fy-shadow)]">
        <Dot color={team.color} size={9} />
        <FastLink className="font-medium hover:text-[var(--fy-fg)]" href={`/team/${team.key}`}>{team.name}</FastLink>
        <span aria-hidden className="text-[var(--fy-faint)]">/</span>
        <span className="font-semibold text-[var(--fy-fg)] tabular-nums">{team.key}-{issue.number}</span>
      </nav>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_19rem]">
        <div className="min-w-0 space-y-4">
          <motion.section variants={cardV} className="panel p-5 sm:p-6">
            <EditableText
              key={`t${issue.title}`}
              label="Title"
              value={issue.title}
              required
              onSave={(title) => save({ title })}
              className="text-[24px] font-semibold leading-[1.2] tracking-[-0.025em] sm:text-[26px]"
            />
            <EditableText
              key={`d${issue.description}`}
              label="Description"
              value={issue.description}
              placeholder="Add a description…"
              onSave={(description) => save({ description })}
              className="mt-3.5 min-h-28 text-[15px] leading-relaxed text-[var(--fy-fg)]/90"
              multiline
            />
          </motion.section>

          <motion.section variants={cardV} className="panel p-5">
            <h2 className="mb-3.5 text-[16px] font-semibold tracking-[-0.015em]">Activity</h2>
            <ol className="space-y-3">
              {feed.map((f) =>
                f.kind === "activity" ? (
                  <li key={f.id} className="flex items-center gap-2.5 px-1 text-[13.5px] text-[var(--fy-muted-fg)]">
                    <Avatar name={f.actorName ?? "Former user"} src={f.actorAvatarUrl} size={24} />
                    <p className="flex min-w-0 flex-wrap items-center gap-1.5 wrap-anywhere">
                      <span className="font-semibold text-[var(--fy-fg)]">{f.actorName ?? "Former user"}</span>
                      {f.actorRole === "admin" ? <AdminBadge /> : null}
                      <span>{f.text} · <Ago date={f.at} /></span>
                    </p>
                  </li>
                ) : (
                  <li
                    key={f.id}
                    className={`rounded-lg bg-[var(--fy-muted)] p-3.5 ${
                      f.authorRole === "admin" ? "ring-1 ring-amber-500/35" : ""
                    }`}
                  >
                    <div className="mb-2 flex items-center gap-2.5">
                      <Avatar name={f.authorName ?? "Former user"} src={f.authorAvatarUrl} size={28} />
                      <span className="text-[14px] font-semibold">{f.authorName ?? "Former user"}</span>
                      {f.authorRole === "admin" ? <AdminBadge /> : null}
                      <span className="text-[12.5px] text-[var(--fy-faint)]"><Ago date={f.at} /></span>
                      {(f.authorId === me.id || me.role === "admin") ? (
                        <button
                          className="btn btn-ghost ml-auto min-h-7 px-2.5 text-xs text-[var(--fy-muted-fg)]"
                          onClick={() => remove(f.id)}
                        >
                          Delete
                        </button>
                      ) : null}
                    </div>
                    <p className="text-[14.5px] leading-relaxed wrap-anywhere whitespace-pre-wrap">{f.body}</p>
                  </li>
                ),
              )}
            </ol>
            <CommentBox onSend={comment} people={meta.people} />
          </motion.section>
        </div>

        <motion.aside variants={cardV} aria-label="Properties" className="panel divide-y divide-[var(--fy-border)] p-4">
          <div className="pb-3">
            <h2 className="mb-2 text-[14.5px] font-semibold">Properties</h2>
            {row("Status", <StatusPicker full value={issue.status} onChange={(status) => save({ status })} />)}
            {row("Priority", <PriorityPicker full value={issue.priority} onChange={(priority) => save({ priority })} />)}
            {row("Assignee", <AssigneePicker full people={meta.people} name={issue.assigneeName} value={issue.assigneeId} onChange={(assigneeId) => save({ assigneeId })} />)}
            {row("Project", <ProjectPicker projects={meta.projects} value={issue.projectId} onChange={(projectId) => save({ projectId })} />)}
            {row("Labels", <LabelPicker labels={meta.labels} value={issue.labels.map((l) => l.id)} onChange={(labelIds) => save({ labelIds })} />)}
            {row(
              "Due date",
              <input
                key={issue.dueDate}
                type="date"
                aria-label="Due date"
                defaultValue={issue.dueDate ?? ""}
                className="rounded-md bg-[var(--fy-muted)] px-2.5 py-1.5 text-[13.5px] text-[var(--fy-fg)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--fy-600)]"
                onBlur={(e) => { const v = e.target.value || null; if (v !== issue.dueDate) save({ dueDate: v }); }}
              />,
            )}
          </div>
          <div className="space-y-3 pt-3.5">
            <p className="text-[13px] text-[var(--fy-faint)]">
              Created by <span className="font-medium text-[var(--fy-fg)]">{issue.creatorName ?? "a former user"}</span> <Ago date={issue.createdAt} />
            </p>
            {(me.role === "admin" || issue.creatorId === me.id) ? (
              <button className="btn btn-danger w-full" onClick={() => setConfirming(true)}>
                <Trash2 className="h-4 w-4" />
                Delete issue
              </button>
            ) : null}
          </div>
        </motion.aside>
      </div>

      {confirming ? (
        <Dialog title={`Delete ${team.key}-${issue.number}?`} onClose={() => setConfirming(false)}>
          <Form
            submit="Delete issue"
            onSubmit={async () => {
              const r = await act(deleteIssue(issue.id), "Issue deleted");
              if (r) router.push(`/team/${r.data.teamKey}`);
            }}
            footer={<button type="button" className="btn" onClick={() => setConfirming(false)}>Keep it</button>}
          >
            <p className="text-[var(--fy-muted-fg)]">Its comments and history are deleted too. This can’t be undone.</p>
          </Form>
        </Dialog>
      ) : null}
    </motion.div>
  );
}

function EditableText({
  value,
  label,
  onSave,
  required,
  multiline,
  className,
  placeholder,
}: {
  value: string;
  label: string;
  onSave: (v: string) => void;
  required?: boolean;
  multiline?: boolean;
  className: string;
  placeholder?: string;
}) {
  const [text, setText] = useState(value);
  const cancel = useRef(false);
  return (
    <textarea
      aria-label={label}
      value={text}
      rows={1}
      placeholder={placeholder}
      onChange={(e) => setText(multiline ? e.target.value : e.target.value.replace(/\n/g, " "))}
      onKeyDown={(e) => {
        if (e.key === "Escape") { cancel.current = true; setText(value); e.currentTarget.blur(); }
        if (e.key === "Enter" && (!multiline || e.ctrlKey || e.metaKey)) { e.preventDefault(); e.currentTarget.blur(); }
      }}
      onBlur={() => {
        if (cancel.current) { cancel.current = false; return; }
        if (required && !text.trim()) return setText(value);
        if (text !== value) onSave(text);
      }}
      className={`-mx-2 block w-[calc(100%+1rem)] resize-none rounded-xl bg-transparent px-2 py-1 field-sizing-content outline-none placeholder:text-[var(--fy-faint)] hover:bg-[var(--fy-muted)]/60 focus:bg-[var(--fy-muted)] ${className}`}
    />
  );
}

function CommentBox({ onSend, people }: { onSend: (body: string, failed: () => void) => void; people: TeamMeta["people"] }) {
  const [body, setBody] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const typing = body.match(/(?:^|\s)@([a-z0-9._-]*)$/i);
  const matches = typing
    ? people.filter((p) => p.username.startsWith(typing[1].toLowerCase()) || p.name.toLowerCase().startsWith(typing[1].toLowerCase())).slice(0, 5)
    : [];
  return (
    <Form
      className="mt-5 space-y-2.5"
      submit="Post comment"
      onSubmit={async () => {
        if (!body.trim()) return;
        onSend(body.trim(), () => setBody((now) => now || body));
        setBody("");
      }}
    >
      <textarea
        ref={box}
        aria-label="Write a comment"
        className="input min-h-24 field-sizing-content"
        required
        placeholder="Write a comment. Type @ to mention someone…"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            e.currentTarget.form!.requestSubmit();
          }
        }}
      />
      {matches.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {matches.map((p) => (
            <button
              key={p.id}
              type="button"
              className="btn min-h-8 px-3 text-xs"
              onClick={() => { setBody(body.replace(/@[a-z0-9._-]*$/i, `@${p.username} `)); box.current!.focus(); }}
            >
              <Avatar name={p.name} src={p.avatarUrl} size={18} />
              {p.name}
            </button>
          ))}
        </div>
      ) : null}
    </Form>
  );
}
