import { PRIORITY_LABEL, STATUS_LABEL, type Status } from "@/lib/constants";
import { avatarTint, initialsOf, resolveAvatar } from "@/lib/theme";

const STATUS_STYLE: Record<Status, { color: string; fill: number }> = {
  backlog: { color: "var(--fy-hatch)", fill: 0 },
  todo: { color: "var(--fy-muted-fg)", fill: 0 },
  in_progress: { color: "var(--fy-amber)", fill: 0.5 },
  in_review: { color: "var(--fy-blue)", fill: 0.75 },
  done: { color: "var(--fy-600)", fill: 1 },
  canceled: { color: "var(--fy-hatch)", fill: 1 },
};

export function StatusIcon({ status }: { status: Status }) {
  const { color, fill } = STATUS_STYLE[status];
  const c = 2 * Math.PI * 2.5;
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" role="img" aria-label={STATUS_LABEL[status]} className="shrink-0">
      <circle cx="8" cy="8" r="6.25" fill={fill === 1 ? color : "none"} stroke={color} strokeWidth="1.6" strokeDasharray={status === "backlog" ? "1.6 2.3" : undefined} />
      {fill > 0 && fill < 1 ? (
        <circle cx="8" cy="8" r="2.5" fill="none" stroke={color} strokeWidth="5" strokeDasharray={`${c * fill} ${c}`} transform="rotate(-90 8 8)" />
      ) : null}
      {status === "done" ? <path d="m5 8.2 2.1 2.1L11 6.2" fill="none" stroke="var(--fy-card)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /> : null}
      {status === "canceled" ? <path d="m5.8 5.8 4.4 4.4m0-4.4-4.4 4.4" stroke="var(--fy-card)" strokeWidth="1.8" strokeLinecap="round" /> : null}
    </svg>
  );
}

export function PriorityIcon({ priority }: { priority: number }) {
  const label = PRIORITY_LABEL[priority];
  if (priority === 1) {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" role="img" aria-label={label} className="shrink-0">
        <rect x="1.5" y="1.5" width="13" height="13" rx="4" fill="var(--fy-rose)" />
        <path d="M8 4.5v4.2" stroke="#fdfdfc" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="8" cy="11.4" r="1" fill="#fdfdfc" />
      </svg>
    );
  }
  const bars = priority === 0 ? 0 : 5 - priority;
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" role="img" aria-label={label} className="shrink-0">
      {priority === 0
        ? [2, 6.5, 11].map((x) => <rect key={x} x={x} y="7.2" width="3" height="1.6" rx=".8" fill="var(--fy-hatch)" />)
        : [0, 1, 2].map((i) => (
            <rect
              key={i}
              x={2 + i * 4.5}
              y={9.5 - i * 3.2}
              width="3"
              height={4 + i * 3.2}
              rx="1.2"
              fill={priority === 2 ? "var(--fy-rose)" : priority === 3 ? "var(--fy-amber)" : "var(--fy-fg)"}
              opacity={i < bars ? 1 : 0.22}
            />
          ))}
    </svg>
  );
}

export function Avatar({ name, src, size = 24, tint, ring }: { name: string | null; src?: string | null; size?: number; tint?: string; ring?: string }) {
  if (!name) {
    return (
      <span
        role="img"
        aria-label="Unassigned"
        title="Unassigned"
        style={{ width: size, height: size }}
        className="inline-block shrink-0 rounded-full border border-dashed border-[var(--fy-hatch)]"
      />
    );
  }
  const img = resolveAvatar(name, src);
  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(9, Math.round(size * 0.36)),
        background: tint ?? avatarTint(name),
        boxShadow: ring ? `0 0 0 2px ${ring}` : undefined,
      }}
      className="relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold tracking-[0.02em] text-[rgb(9_9_11/0.82)]"
    >
      {img ? (
        <img
          src={img}
          alt=""
          width={size}
          height={size}
          draggable={false}
          className="h-full w-full object-cover select-none"
        />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}

export const Dot = ({ color, size = 10 }: { color: string; size?: number }) => (
  <span aria-hidden style={{ background: color, width: size, height: size }} className="inline-block shrink-0 rounded-full" />
);

export function AdminBadge({ label = "Admin" }: { label?: string }) {
  return (
    <span className="admin-badge-shimmer inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#1c1404]">
      <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3 shrink-0" fill="currentColor">
        <path d="M2 12.2 1.2 4.6l3.4 2.7L8 3l3.4 4.3 3.4-2.7-.8 7.6H2Zm.3 1.3h11.4v1.1H2.3v-1.1Z" />
      </svg>
      {label}
    </span>
  );
}

const PATHS = {
  home: "M2.5 7.5 8 3l5.5 4.5V13a.5.5 0 0 1-.5.5h-3.2V10H6.2v3.5H3a.5.5 0 0 1-.5-.5z",
  inbox: "M2.5 9.5 4.3 3.5h7.4l1.8 6v3h-11zM2.5 9.5h3l1 1.5h3l1-1.5h3",
  project: "m8 2.2 5.2 2.9v5.8L8 13.8l-5.2-2.9V5.1zM2.8 5.1 8 8l5.2-2.9M8 8v5.8",
  search: "M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9m3.3-1.2 3.2 3.2",
  plus: "M8 3v10M3 8h10",
  settings: "M2.5 5h6m3 0h2m-11 6h2m3 0h6M10 3.2v3.6M6 9.2v3.6",
  shield: "M8 2 13 4v4c0 3-2.2 5-5 6-2.8-1-5-3-5-6V4z",
  menu: "M2.5 4.5h11M2.5 8h11M2.5 11.5h11",
  out: "M6.5 13.5h-3v-11h3M10 5l3 3-3 3m3-3H6",
  close: "m4 4 8 8m0-8-8 8",
  check: "m3.5 8.5 3 3 6-7",
};

export function Icon({ name, className }: { name: keyof typeof PATHS; className?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className ?? "shrink-0"}>
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5 text-[20px] font-semibold tracking-[-0.03em] text-[var(--fy-fg)]">
      <img
        src="/logo.jpg"
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
        aria-hidden="true"
        className="shrink-0 rounded-[22%] object-cover select-none"
      />
      <span>Trackmate</span>
    </span>
  );
}
