"use client";
import Link from "next/link";
import { useState } from "react";
import { Copy, Plus, Search, UserPlus } from "lucide-react";
import { createUser, deleteLabel, dismissReset, issueResetLink, saveLabel, saveTeam, setTeamArchived, updateProfile, updateUser } from "@/app/actions";
import { COLORS } from "@/lib/constants";
import type { AdminTeam, AdminUser } from "@/lib/services/admin";
import { Magnetic, ViewHead } from "./fernly";
import { Avatar, Dot } from "./icons";
import { useAct, useToast } from "./toast";
import { Ago, CheckList, ColorField, Dialog, Field, Form } from "./ui";

const val = (d: FormData, k: string) => String(d.get(k) ?? "");
const all = (d: FormData, k: string) => d.getAll(k).map(String);

function Secret({ label, value }: { label: string; value: string }) {
  const toast = useToast();
  return (
    <div>
      <p className="label">{label}</p>
      <div className="flex gap-2">
        <input readOnly aria-label={label} value={value} className="input font-mono text-xs" onFocus={(e) => e.target.select()} />
        <button
          type="button"
          className="btn px-4"
          onClick={() => navigator.clipboard.writeText(value).then(() => toast("Copied"), () => toast("Copying is blocked here. Select the text and copy it.", true))}
        >
          <Copy className="h-3.5 w-3.5" />
          Copy
        </button>
      </div>
    </div>
  );
}

function ResetLinkDialog({ username, token, onClose }: { username: string; token: string; onClose: () => void }) {
  return (
    <Dialog title={`Reset link for ${username}`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-[var(--fy-muted-fg)]">Send this link to {username} privately. It works once and expires in 24 hours. It won’t be shown again.</p>
        <Secret label="Reset link" value={`${location.origin}/reset#${token}`} />
      </div>
    </Dialog>
  );
}

export function ResetRequests({ requests }: { requests: { id: string; name: string; username: string; createdAt: Date }[] }) {
  const act = useAct();
  const [link, setLink] = useState<{ username: string; token: string } | null>(null);
  return (
    <>
      {requests.length > 0 ? (
        <section className="mb-6">
          <h2 className="mb-3 text-[18px] font-medium tracking-[-0.02em]">Password help needed</h2>
          <ul className="panel divide-y divide-[var(--fy-border)] overflow-hidden">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3.5 px-5 py-3.5">
                <Avatar name={r.name} size={36} />
                <p className="flex-1 text-[14.5px]">
                  <span className="font-semibold">{r.name}</span>{" "}
                  <span className="text-[var(--fy-muted-fg)]">@{r.username} asked <Ago date={r.createdAt} /></span>
                </p>
                <button className="btn btn-ghost" onClick={() => act(dismissReset(r.id), "Request dismissed")}>Dismiss</button>
                <button className="btn btn-primary" onClick={async () => { const x = await act(issueResetLink(r.id)); if (x) setLink(x.data); }}>Create reset link</button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {link ? <ResetLinkDialog {...link} onClose={() => setLink(null)} /> : null}
    </>
  );
}

export function UsersTable({ users, teams, meId }: { users: AdminUser[]; teams: { id: string; name: string }[]; meId: string }) {
  const act = useAct();
  const [editing, setEditing] = useState<AdminUser | "new" | null>(null);
  const [created, setCreated] = useState<{ username: string; password: string } | null>(null);
  const [link, setLink] = useState<{ username: string; token: string } | null>(null);
  const [q, setQ] = useState("");
  const u = editing === "new" ? null : editing;
  const teamName = new Map(teams.map((t) => [t.id, t.name]));
  const shown = users.filter((x) => `${x.name} ${x.username} ${x.email}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <ViewHead title="People" sub={`${users.length} workspace ${users.length === 1 ? "account" : "accounts"}.`} id="tm-h-admin-users">
        <Magnetic className="fy-primary" onClick={() => setEditing("new")}>
          <UserPlus className="h-4 w-4" />
          Add person
        </Magnetic>
      </ViewHead>

      <div className="mb-3 flex items-center justify-between gap-2.5">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fy-faint)]" />
          <input
            type="search"
            className="h-10 w-full rounded-lg bg-[var(--fy-card)] pl-9 pr-3.5 text-[14px] shadow-[0_0_0_1px_var(--fy-border),var(--fy-shadow)] outline-none placeholder:text-[var(--fy-faint)] focus-visible:shadow-[0_0_0_2px_var(--fy-600)]"
            aria-label="Find a person"
            placeholder="Find a person"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>

      <div className="panel overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-[var(--fy-border)]">
              <th className="th">Name</th>
              <th className="th">Email</th>
              <th className="th">Role</th>
              <th className="th">Teams</th>
              <th className="th"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--fy-border)]">
            {shown.map((x) => (
              <tr key={x.id} className={x.active ? "hover:bg-[var(--fy-muted)]/50" : "text-[var(--fy-muted-fg)] opacity-75"}>
                <td className="td">
                  <div className="flex items-center gap-3">
                    <Avatar name={x.name} size={36} />
                    <div>
                      <p className="font-semibold">{x.name}</p>
                      <p className="text-xs text-[var(--fy-faint)]">@{x.username}</p>
                    </div>
                  </div>
                </td>
                <td className="td text-[var(--fy-muted-fg)]">{x.email}</td>
                <td className="td whitespace-nowrap">
                  <span className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium shadow-[inset_0_0_0_1px_currentColor] ${
                    !x.active
                      ? "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
                      : x.role === "admin"
                        ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                        : "bg-[var(--fy-muted)] text-[var(--fy-muted-fg)]"
                  }`}>
                    {x.role === "admin" ? "Admin" : "Member"}
                    {!x.active ? " · Deactivated" : x.mustChangePassword ? " · Temp password" : ""}
                  </span>
                </td>
                <td className="td text-[var(--fy-muted-fg)]">
                  {x.role === "admin" ? "All teams" : x.teamIds.map((id) => teamName.get(id)).filter(Boolean).join(", ") || "None"}
                </td>
                <td className="td text-right whitespace-nowrap">
                  {x.active ? (
                    <button className="btn btn-ghost min-h-8 px-3 text-xs" onClick={async () => { const r = await act(issueResetLink(x.id)); if (r) setLink(r.data); }}>
                      Reset password
                    </button>
                  ) : null}
                  <button className="btn btn-ghost min-h-8 px-3 text-xs" aria-label={`Edit ${x.name}`} onClick={() => setEditing(x)}>
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length ? <p className="p-6 text-center text-[var(--fy-faint)]">Nobody matches “{q}”.</p> : null}
      </div>

      {editing ? (
        <Dialog title={u ? `Edit ${u.name}` : "Add person"} onClose={() => setEditing(null)}>
          <Form
            submit={u ? "Save changes" : "Add person"}
            onSubmit={async (d) => {
              const role = u?.id === meId ? "admin" : (val(d, "role") as "admin" | "member");
              const base = { name: val(d, "name"), email: val(d, "email"), role, teamIds: all(d, "teamIds") };
              if (u) {
                if (await act(updateUser(u.id, { ...base, active: u.id === meId || d.has("active") }), "Changes saved")) setEditing(null);
              } else {
                const r = await act(createUser({ ...base, username: val(d, "username"), name: base.name || val(d, "username") }, val(d, "password") || undefined));
                if (r) { setEditing(null); setCreated(r.data); }
              }
            }}
          >
            {!u ? <Field label="Username" name="username" required autoFocus autoCapitalize="none" autoComplete="off" spellCheck={false} hint="They can sign in with this or their email." /> : null}
            <Field label="Email" name="email" type="email" required autoComplete="off" defaultValue={u?.email} />
            <Field label="Full name" name="name" required={!!u} maxLength={80} autoComplete="off" defaultValue={u?.name} hint={u ? undefined : "Optional. Uses the username if left empty."} />
            {!u ? <Field label="Temporary password" name="password" autoComplete="off" minLength={10} hint="Leave empty to generate one. They choose their own at first sign-in." /> : null}
            {u?.id !== meId ? (
              <div>
                <label className="label" htmlFor="urole">Role</label>
                <select id="urole" name="role" className="input" defaultValue={u?.role ?? "member"}>
                  <option value="member">Member: sees only their teams</option>
                  <option value="admin">Admin: full access to everything</option>
                </select>
              </div>
            ) : null}
            <CheckList name="teamIds" legend="Teams" items={teams.map((t) => ({ id: t.id, label: t.name }))} selected={u?.teamIds ?? []} empty="No teams yet. You can add this person to one later." />
            {u && u.id !== meId ? (
              <label className="flex items-center gap-2.5 text-[14px]">
                <input type="checkbox" name="active" defaultChecked={u.active} className="size-4 accent-[var(--fy-700)]" />
                Can sign in
              </label>
            ) : null}
          </Form>
        </Dialog>
      ) : null}

      {created ? (
        <Dialog title={`${created.username} is ready`} onClose={() => setCreated(null)}>
          <div className="space-y-4">
            <p className="text-[var(--fy-muted-fg)]">Send these details privately. The password won’t be shown again, and they will choose their own when they first sign in.</p>
            <Secret label="Username" value={created.username} />
            <Secret label="Temporary password" value={created.password} />
          </div>
        </Dialog>
      ) : null}

      {link ? <ResetLinkDialog {...link} onClose={() => setLink(null)} /> : null}
    </>
  );
}

export function TeamsTable({ teams, people }: { teams: AdminTeam[]; people: { id: string; name: string }[] }) {
  const act = useAct();
  const [editing, setEditing] = useState<AdminTeam | "new" | null>(null);
  const t = editing === "new" ? null : editing;

  return (
    <>
      <ViewHead title="Teams" sub="Issues, projects and access all belong to teams." id="tm-h-admin-teams">
        <Magnetic className="fy-primary" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" />
          New team
        </Magnetic>
      </ViewHead>

      {teams.length ? (
        <ul className="panel divide-y divide-[var(--fy-border)] overflow-hidden">
          {teams.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-[var(--fy-muted)]/50">
              <Dot color={x.color} size={12} />
              <div className="min-w-44 flex-1">
                <p className="text-[15px] font-semibold">
                  {x.archived ? x.name : <Link className="hover:text-[var(--fy-text)] hover:underline" href={`/team/${x.key}`}>{x.name}</Link>}
                  {x.archived ? <span className="ml-2 text-xs font-medium text-[var(--fy-faint)]">Archived</span> : null}
                </p>
                <p className="mt-0.5 text-[13px] text-[var(--fy-muted-fg)]">
                  <span className="font-semibold text-[var(--fy-fg)]">{x.key}</span> · {x.memberIds.length} {x.memberIds.length === 1 ? "member" : "members"} · {x.open} open
                </p>
              </div>
              <button
                className="btn btn-ghost min-h-8 px-3 text-xs"
                onClick={() => act(setTeamArchived(x.id, !x.archived), x.archived ? "Team restored" : "Team archived. Its issues are kept.")}
              >
                {x.archived ? "Restore" : "Archive"}
              </button>
              <button className="btn btn-ghost min-h-8 px-3 text-xs" aria-label={`Edit ${x.name}`} onClick={() => setEditing(x)}>
                Edit
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="panel p-8 text-center text-[var(--fy-muted-fg)]">
          Create a team first. Issues, projects and access all belong to teams.
        </div>
      )}

      {editing ? (
        <Dialog title={t ? `Edit ${t.name}` : "New team"} onClose={() => setEditing(null)}>
          <Form
            submit={t ? "Save changes" : "Create team"}
            onSubmit={async (d) => {
              const hidden = t?.memberIds.filter((id) => !people.some((p) => p.id === id)) ?? [];
              const ok = await act(
                saveTeam(t?.id ?? null, { name: val(d, "name"), key: val(d, "key"), color: val(d, "color"), memberIds: [...hidden, ...all(d, "memberIds")] }),
                t ? "Team saved" : "Team created",
              );
              if (ok) setEditing(null);
            }}
          >
            <Field label="Name" name="name" required maxLength={80} autoFocus defaultValue={t?.name} />
            <Field
              label="Key"
              name="key"
              required
              maxLength={6}
              defaultValue={t?.key}
              className="input uppercase"
              hint={t ? "Changing this renames every issue, so old links stop working." : "Short prefix for issue numbers, like ENG in ENG-12."}
            />
            <ColorField colors={COLORS} value={t?.color ?? COLORS[teams.length % COLORS.length]} />
            <CheckList name="memberIds" legend="Members" items={people.map((p) => ({ id: p.id, label: p.name }))} selected={t?.memberIds ?? []} empty="Nobody to add yet." />
          </Form>
        </Dialog>
      ) : null}
    </>
  );
}

export function Labels({ labels }: { labels: { id: string; name: string; color: string }[] }) {
  const act = useAct();
  const [editing, setEditing] = useState<(typeof labels)[number] | "new" | null>(null);
  const l = editing === "new" ? null : editing;

  return (
    <>
      <ViewHead title="Labels" sub="Labels are shared across every team to categorize issues." id="tm-h-admin-labels">
        <Magnetic className="fy-primary" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" />
          New label
        </Magnetic>
      </ViewHead>

      {labels.length ? (
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {labels.map((x) => (
            <li key={x.id} className="panel flex items-center gap-2.5 px-3.5 py-2.5">
              <Dot color={x.color} size={12} />
              <span className="min-w-0 flex-1 truncate font-semibold">{x.name}</span>
              <button className="btn btn-ghost min-h-8 px-3 text-xs" aria-label={`Edit ${x.name}`} onClick={() => setEditing(x)}>
                Edit
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="panel p-8 text-center text-[var(--fy-muted-fg)]">
          Labels are shared by every team. Add one to start sorting issues.
        </div>
      )}

      {editing ? (
        <Dialog title={l ? "Edit label" : "New label"} onClose={() => setEditing(null)}>
          <Form
            submit={l ? "Save changes" : "Create label"}
            onSubmit={async (d) => {
              if (await act(saveLabel(l?.id ?? null, { name: val(d, "name"), color: val(d, "color") }), "Label saved")) setEditing(null);
            }}
            footer={
              l ? (
                <button
                  type="button"
                  className="btn btn-danger mr-auto"
                  onClick={async () => {
                    if (confirm(`Delete “${l.name}”? It is removed from every issue.`) && (await act(deleteLabel(l.id), "Label deleted"))) setEditing(null);
                  }}
                >
                  Delete label
                </button>
              ) : null
            }
          >
            <Field label="Name" name="name" required maxLength={30} autoFocus defaultValue={l?.name} />
            <ColorField colors={COLORS} value={l?.color ?? COLORS[0]} />
          </Form>
        </Dialog>
      ) : null}
    </>
  );
}

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const act = useAct();
  return (
    <Form submit="Save changes" onSubmit={(d) => act(updateProfile({ name: val(d, "name"), email: val(d, "email") }), "Profile saved")}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" name="name" required maxLength={80} defaultValue={name} autoComplete="name" />
        <Field label="Email" name="email" type="email" required defaultValue={email} autoComplete="email" />
      </div>
    </Form>
  );
}
