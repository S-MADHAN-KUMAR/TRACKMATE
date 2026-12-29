"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Check, X } from "lucide-react";

export type Option = { value: string; label: string; icon?: React.ReactNode };

/**
 * Button that opens a searchable list. Pass an array as `value` for multi-select.
 * `options` is a function so that a board with hundreds of pickers only builds the list that is open.
 */
export function Picker({
  value,
  options,
  onChange,
  label,
  children,
  className = "",
}: {
  value: string | string[];
  options: () => Option[];
  onChange: (value: string) => void;
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const multi = Array.isArray(value);
  const picked = (v: string) => (multi ? value.includes(v) : value === v);
  const shown = (open ? options() : []).filter((o) => o.label.toLowerCase().includes(q.toLowerCase()));

  const toggle = () => {
    const r = btn.current!.getBoundingClientRect(), p = pop.current!;
    if (open) return p.hidePopover();
    const height = Math.min(320, options().length * 36 + 64);
    p.style.left = `${Math.max(8, Math.min(r.left, innerWidth - 252))}px`;
    p.style.top = `${r.bottom + height > innerHeight ? Math.max(8, r.top - height - 6) : r.bottom + 6}px`;
    p.showPopover();
  };
  const choose = (o?: Option) => {
    if (!o) return;
    onChange(o.value);
    if (!multi) pop.current!.hidePopover();
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onPointerDown={() => { wasOpen.current = open; }}
        onClick={(e) => {
          e.stopPropagation();
          if (!wasOpen.current) toggle();
          else if (open) pop.current!.hidePopover();
          wasOpen.current = false;
        }}
        className={className}
      >
        {children}
      </button>
      <div
        ref={pop}
        popover="auto"
        onClick={(e) => e.stopPropagation()}
        onBeforeToggle={(e) => {
          setOpen(e.newState === "open");
          setQ("");
          setAt(Math.max(0, options().findIndex((o) => picked(o.value))));
        }}
        className="fixed inset-auto m-0 w-60 rounded-xl border-0 bg-[var(--fy-card)] p-1 text-sm text-[var(--fy-fg)] shadow-[var(--fy-pop)]"
      >
        {open ? (
          <>
            <input
              autoFocus
              className="w-full rounded-md bg-[var(--fy-muted)] px-2.5 py-1.5 text-[13px] text-[var(--fy-fg)] outline-none placeholder:text-[var(--fy-faint)] focus-visible:shadow-[inset_0_0_0_1.5px_var(--fy-600)]"
              placeholder={label}
              aria-label={label}
              role="combobox"
              aria-expanded
              aria-controls={id}
              aria-activedescendant={shown[at] ? `${id}-${at}` : undefined}
              value={q}
              onChange={(e) => { setQ(e.target.value); setAt(0); }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setAt((at + 1) % Math.max(1, shown.length)); }
                if (e.key === "ArrowUp") { e.preventDefault(); setAt((at - 1 + shown.length) % Math.max(1, shown.length)); }
                if (e.key === "Enter") { e.preventDefault(); choose(shown[at]); }
              }}
            />
            <div role="listbox" id={id} aria-label={label} aria-multiselectable={multi || undefined} className="fy-scroll mt-1 max-h-64 overflow-y-auto">
              {shown.map((o, i) => (
                <div
                  key={o.value}
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={picked(o.value)}
                  onPointerMove={() => setAt(i)}
                  onClick={() => choose(o)}
                  className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition-colors ${i === at ? "bg-[var(--fy-soft)]" : ""}`}
                >
                  {o.icon}
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {picked(o.value) ? <Check className="h-4 w-4 text-[var(--fy-mark)]" strokeWidth={2.4} /> : null}
                </div>
              ))}
              {!shown.length ? <p className="px-2.5 py-3 text-[var(--fy-faint)]">Nothing matches.</p> : null}
            </div>
          </>
        ) : null}
      </div>
    </>
  );
}

export function Dialog({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      className={`fy-scroll w-[calc(100%-1.5rem)] ${wide ? "max-w-2xl" : "max-w-[420px]"} max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-xl border-0 bg-[var(--fy-card)] p-4 text-[var(--fy-fg)] shadow-[0_0_0_1px_var(--fy-border),0_28px_70px_-20px_rgb(0_0_0/0.6)] sm:p-5`}
    >
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <h2 className="text-[18px] font-semibold tracking-[-0.025em]">{title}</h2>
        <button
          type="button"
          className="fy-focus grid h-8 w-8 place-items-center rounded-lg text-[var(--fy-muted-fg)] transition-colors hover:bg-[var(--fy-muted)] hover:text-[var(--fy-fg)]"
          aria-label="Close"
          onClick={() => ref.current!.close()}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

/** Form that tracks its own pending state and never submits twice. */
export function Form({
  onSubmit,
  submit,
  children,
  footer,
  className = "space-y-4",
}: {
  onSubmit: (data: FormData) => Promise<unknown>;
  submit: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <form
      className={className}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        try {
          await onSubmit(new FormData(e.currentTarget));
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
        {footer}
        <button className="btn btn-primary h-10 px-5 text-[14px]" disabled={busy}>
          {busy ? "Working…" : submit}
        </button>
      </div>
    </form>
  );
}

export function Field({ label, hint, ...props }: { label: string; hint?: string } & React.ComponentProps<"input">) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} className="input" aria-describedby={hint ? `${id}-h` : undefined} {...props} />
      {hint ? <p id={`${id}-h`} className="mt-1 text-xs text-[var(--fy-faint)]">{hint}</p> : null}
    </div>
  );
}

export function ColorField({ colors, value }: { colors: string[]; value: string }) {
  return (
    <fieldset>
      <legend className="label">Color</legend>
      <div className="flex flex-wrap gap-2.5">
        {colors.map((c, i) => (
          <label key={c} className="cursor-pointer">
            <input type="radio" name="color" value={c} defaultChecked={c === value} aria-label={`Color ${i + 1}`} className="peer sr-only" />
            <span style={{ background: c }} className="block size-7 rounded-full ring-offset-2 ring-offset-[var(--fy-card)] transition-transform hover:scale-110 peer-checked:ring-2 peer-checked:ring-[var(--fy-600)] peer-focus-visible:ring-4" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function CheckList({
  name,
  legend,
  items,
  selected,
  empty,
}: {
  name: string;
  legend: string;
  items: { id: string; label: string }[];
  selected: string[];
  empty: string;
}) {
  return (
    <fieldset>
      <legend className="label">{legend}</legend>
      {items.length ? (
        <div className="fy-scroll max-h-44 overflow-y-auto rounded-xl border-[1.5px] border-[var(--fy-border)] bg-[var(--fy-muted)] p-1.5">
          {items.map((i) => (
            <label key={i.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14px] hover:bg-[var(--fy-soft)]">
              <input type="checkbox" name={name} value={i.id} defaultChecked={selected.includes(i.id)} className="size-4 accent-[var(--fy-700)]" />
              {i.label}
            </label>
          ))}
        </div>
      ) : (
        <p className="text-[13.5px] text-[var(--fy-faint)]">{empty}</p>
      )}
    </fieldset>
  );
}

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31536000],
  ["month", 2592000],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
];
const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function Ago({ date }: { date: Date }) {
  const s = (new Date(date).getTime() - Date.now()) / 1000;
  const u = units.find(([, n]) => Math.abs(s) >= n);
  return (
    <time dateTime={new Date(date).toISOString()} title={new Date(date).toLocaleString("en")} suppressHydrationWarning>
      {u ? rtf.format(Math.round(s / u[1]), u[0]) : "just now"}
    </time>
  );
}

export function DueDate({ date, open }: { date: string; open: boolean }) {
  const today = new Date().toLocaleDateString("en-CA");
  const text = new Date(`${date}T00:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" });
  const late = open && date < today;
  return (
    <span
      suppressHydrationWarning
      title={late ? "Overdue" : "Due date"}
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11.5px] whitespace-nowrap ${
        late ? "bg-[var(--fy-rose-bg)] font-semibold text-[var(--fy-rose)]" : "text-[var(--fy-muted-fg)]"
      }`}
    >
      {late ? "Overdue · " : ""}
      {text}
    </span>
  );
}

export function LabelChip({ name, color }: { name: string; color: string }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap"
      style={{
        color: color,
        background: `color-mix(in srgb, ${color} 14%, transparent)`,
      }}
    >
      <span aria-hidden style={{ background: color }} className="size-1.5 rounded-full" />
      {name}
    </span>
  );
}
