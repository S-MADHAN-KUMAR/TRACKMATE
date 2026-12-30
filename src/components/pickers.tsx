"use client";
import { PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL, type Status } from "@/lib/constants";
import type { TeamMeta } from "@/lib/services/issues";
import { Avatar, Dot, PriorityIcon, StatusIcon } from "./icons";
import { LabelChip, Picker } from "./ui";

type P<T> = { value: T; onChange: (v: T) => void; full?: boolean };
const cls = (full?: boolean) =>
  full
    ? "inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-md bg-[var(--fy-muted)] px-2.5 text-left text-[13.5px] font-medium transition-colors hover:bg-[var(--fy-soft)]"
    : "inline-grid size-7 shrink-0 place-items-center rounded-md transition-colors hover:bg-[var(--fy-soft)]";
const Text = ({ show, children }: { show?: boolean; children: React.ReactNode }) =>
  show ? <span className="truncate">{children}</span> : null;

export function StatusPicker({ value, onChange, full }: P<Status>) {
  return (
    <Picker
      label="Change status"
      value={value}
      className={cls(full)}
      onChange={(v) => onChange(v as Status)}
      options={() => STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s], icon: <StatusIcon status={s} /> }))}
    >
      <StatusIcon status={value} />
      <Text show={full}>{STATUS_LABEL[value]}</Text>
    </Picker>
  );
}

export function PriorityPicker({ value, onChange, full }: P<number>) {
  return (
    <Picker
      label="Change priority"
      value={String(value)}
      className={cls(full)}
      onChange={(v) => onChange(Number(v))}
      options={() => PRIORITIES.map((p) => ({ value: String(p), label: PRIORITY_LABEL[p], icon: <PriorityIcon priority={p} /> }))}
    >
      <PriorityIcon priority={value} />
      <Text show={full}>{PRIORITY_LABEL[value]}</Text>
    </Picker>
  );
}

export function AssigneePicker({
  value,
  onChange,
  full,
  people,
  name,
}: P<string | null> & { people: TeamMeta["people"]; name?: string | null }) {
  const found = people.find((p) => p.id === value);
  const shown = found?.name ?? (value ? name ?? null : null);
  return (
    <Picker
      label="Assign to"
      value={value ?? ""}
      className={cls(full)}
      onChange={(v) => onChange(v || null)}
      options={() => [
        { value: "", label: "Unassigned", icon: <Avatar name={null} size={22} /> },
        ...people.map((p) => ({ value: p.id, label: p.name, icon: <Avatar name={p.name} src={p.avatarUrl} size={22} /> })),
      ]}
    >
      <Avatar name={shown} src={found?.avatarUrl} size={full ? 22 : 24} ring="var(--fy-card)" />
      <Text show={full}>{shown ?? "Unassigned"}</Text>
    </Picker>
  );
}

export function ProjectPicker({
  value,
  onChange,
  projects,
}: P<string | null> & { projects: TeamMeta["projects"] }) {
  return (
    <Picker
      label="Set project"
      value={value ?? ""}
      className={cls(true)}
      onChange={(v) => onChange(v || null)}
      options={() => [{ value: "", label: "No project" }, ...projects.map((p) => ({ value: p.id, label: p.name }))]}
    >
      <Text show>{projects.find((p) => p.id === value)?.name ?? "No project"}</Text>
    </Picker>
  );
}

export function LabelPicker({
  value,
  onChange,
  labels,
}: P<string[]> & { labels: TeamMeta["labels"] }) {
  const on = labels.filter((l) => value.includes(l.id));
  return (
    <Picker
      label="Set labels"
      value={value}
      className={`${cls(true)} flex-wrap py-1`}
      onChange={(id) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])}
      options={() => labels.map((l) => ({ value: l.id, label: l.name, icon: <Dot color={l.color} /> }))}
    >
      {on.length ? on.map((l) => <LabelChip key={l.id} {...l} />) : <span className="text-[var(--fy-muted-fg)]">No labels</span>}
    </Picker>
  );
}
