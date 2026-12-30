"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useSpring, type Variants } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { avatarTint, initialsOf, resolveAvatar } from "@/lib/theme";
import { cn } from "@/lib/utils";

export const E_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const E_P4: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const E_IN: [number, number, number, number] = [0.4, 0, 1, 1];
export const E_INOUT: [number, number, number, number] = [0.65, 0, 0.35, 1];

export const viewV: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.06 } },
};
export const cardV: Variants = {
  hidden: { opacity: 0, y: 24, scale: 0.99 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.65, ease: E_OUT } },
};
export const fileV: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: E_OUT } },
};
export const rowV: Variants = {
  hidden: { opacity: 0, x: 14 },
  show: (i: number) => ({ opacity: 1, x: 0, transition: { duration: 0.45, ease: E_OUT, delay: 0.25 + i * 0.04 } }),
};

export function FernlyMark({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <img
      src="/logo.jpg"
      alt=""
      aria-hidden="true"
      className={cn("shrink-0 rounded-[22%] object-cover select-none", className)}
    />
  );
}

export function PastelAvatar({
  name,
  src,
  size = 40,
  tint,
  ring,
  className,
}: {
  name: string | null;
  src?: string | null;
  size?: number;
  tint?: string;
  ring?: string;
  className?: string;
}) {
  const img = resolveAvatar(name, src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!name) {
    return (
      <span
        role="img"
        aria-label="Unassigned"
        title="Unassigned"
        style={{ width: size, height: size }}
        className={cn("inline-block shrink-0 rounded-full border border-dashed border-[var(--fy-hatch)]", className)}
      />
    );
  }
  const bg = tint ?? avatarTint(name);
  const showImg = Boolean(img) && failedSrc !== img;
  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      style={{
        width: size,
        height: size,
        background: bg,
        fontSize: Math.max(9, Math.round(size * 0.34)),
        boxShadow: ring ? `0 0 0 2px ${ring}` : undefined,
      }}
      className={cn(
        "relative inline-grid flex-none place-items-center overflow-hidden rounded-full font-semibold tracking-[0.02em] text-[rgb(9_9_11/0.82)]",
        className,
      )}
    >
      {showImg ? (
        <img
          src={img!}
          alt=""
          width={size}
          height={size}
          draggable={false}
          onError={() => setFailedSrc(img)}
          className="h-full w-full object-cover select-none"
        />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}

export function Magnetic({
  children,
  className = "",
  onClick,
  label,
  type = "button",
  disabled,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  label?: string;
  type?: "button" | "submit";
  disabled?: boolean;
}) {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const x = useSpring(mx, { stiffness: 260, damping: 26, mass: 0.6 });
  const y = useSpring(my, { stiffness: 260, damping: 26, mass: 0.6 });
  return (
    <motion.button
      type={type}
      disabled={disabled}
      aria-label={label}
      onClick={onClick}
      style={{ x, y }}
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== "mouse" || disabled) return;
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left - r.width / 2) * 0.22);
        my.set((e.clientY - r.top - r.height / 2) * 0.26);
      }}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
      }}
      className={cn(
        "fy-focus inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-[14.5px] font-medium transition-[background-color,box-shadow,color] duration-200 disabled:opacity-50",
        className,
      )}
    >
      {children}
    </motion.button>
  );
}

export function RiseTitle({ text, id }: { text: string; id?: string }) {
  const words = text.split(" ");
  let n = 0;
  return (
    <h1 id={id} aria-label={text} className="text-[26px] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-[30px]">
      {words.map((w, wi) => (
        <span key={wi}>
          {wi > 0 ? " " : null}
          <span aria-hidden="true" className="-mb-[0.08em] inline-block overflow-hidden pb-[0.08em] align-top">
            {[...w].map((c, ci) => {
              const i = n++;
              return (
                <motion.span
                  key={ci}
                  className="inline-block"
                  initial={{ y: "115%" }}
                  animate={{ y: "0%" }}
                  transition={{ duration: 0.72, ease: E_P4, delay: 0.04 + i * 0.02 }}
                >
                  {c}
                </motion.span>
              );
            })}
          </span>
        </span>
      ))}
    </h1>
  );
}

export function ViewHead({
  title,
  sub,
  id,
  prefix,
  children,
}: {
  title: string;
  sub?: string;
  id?: string;
  prefix?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-5 gap-y-3">
      <div className="min-w-0">
        <div className="flex items-center gap-3">
          {prefix}
          <RiseTitle text={title} id={id} />
        </div>
        {sub ? (
          <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: E_OUT, delay: 0.1 }} className="mt-1 text-[14.5px] text-[var(--fy-muted-fg)]">
            {sub}
          </motion.p>
        ) : null}
      </div>
      {children ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: E_OUT, delay: 0.14 }}
          className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none"
        >
          {children}
        </motion.div>
      ) : null}
    </div>
  );
}

export function useCountUp(to: number, { duration = 1.1, delay = 0.25 }: { duration?: number; delay?: number } = {}) {
  const reduce = useReducedMotion();
  const [v, setV] = useState(reduce ? to : 0);
  const cur = useRef(reduce ? to : 0);
  const first = useRef(true);
  useEffect(() => {
    if (reduce) {
      cur.current = to;
      setV(to);
      return;
    }
    const c = animate(cur.current, to, {
      duration,
      delay: first.current ? delay : 0,
      ease: E_OUT,
      onUpdate: (x) => {
        cur.current = x;
        setV(x);
      },
    });
    first.current = false;
    return () => c.stop();
  }, [to, reduce, duration, delay]);
  return v;
}

export function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const v = useCountUp(value);
  return (
    <>
      {Math.round(v)}
      {suffix}
    </>
  );
}

export function Card({
  children,
  className = "",
  area,
  label,
  lift,
  as = "section",
}: {
  children: ReactNode;
  className?: string;
  area?: string;
  label?: string;
  lift?: boolean;
  as?: "section" | "article";
}) {
  const Comp = as === "article" ? motion.article : motion.section;
  return (
    <Comp
      variants={cardV}
      aria-label={label}
      whileHover={lift ? { y: -4, transition: { duration: 0.4, ease: E_OUT } } : undefined}
      style={area ? { gridArea: area } : undefined}
      className={cn("relative min-w-0 rounded-xl bg-[var(--fy-card)] p-4 shadow-[0_0_0_1px_var(--fy-border),var(--fy-shadow)] sm:p-5", className)}
    >
      {children}
    </Comp>
  );
}

export function CardTitle({ children, id, className }: { children: ReactNode; id?: string; className?: string }) {
  return (
    <h2 id={id} className={cn("text-[16px] font-semibold tracking-[-0.015em]", className)}>
      {children}
    </h2>
  );
}

export function ChipBtn({
  children,
  onClick,
  icon: Icon,
  className,
}: {
  children: ReactNode;
  onClick: () => void;
  icon: LucideIcon;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "fy-chip fy-focus inline-flex h-8 flex-none items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] font-medium transition-colors",
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={2} />
      {children}
    </button>
  );
}

export function Seg<T extends string>({
  options,
  value,
  onChange,
  label,
  id,
}: {
  options: { id: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  id: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="fy-noscroll relative inline-flex max-w-full gap-0.5 overflow-x-auto rounded-lg bg-[var(--fy-card)] p-1 shadow-[0_0_0_1px_var(--fy-border),var(--fy-shadow)]"
    >
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.id)}
            className={cn(
              "fy-focus-in relative h-8 flex-none whitespace-nowrap rounded-md px-3.5 text-[13.5px] font-medium transition-colors duration-200",
              on ? "text-white" : "text-[var(--fy-muted-fg)] hover:text-[var(--fy-fg)]",
            )}
          >
            {on ? (
              <motion.span
                layoutId={`${id}-pill`}
                className="fy-primary absolute inset-0 rounded-md"
                transition={{ type: "spring", bounce: 0, duration: 0.4 }}
              />
            ) : null}
            <span className="relative inline-flex items-center gap-1.5">
              {o.label}
              {o.count !== undefined ? (
                <span className={cn("text-[11.5px] tabular-nums", on ? "text-white/80" : "text-[var(--fy-faint)]")}>{o.count}</span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
