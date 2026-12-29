"use client";
/**
 * Smoke Login — split sign-in shell featuring the Trackmate cat logo panel
 * alongside the sign-in form with grain backdrop and light/dark toggle.
 */
import {
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Eye, EyeOff, LoaderCircle, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

export type SmokeLoginProvider = "apple" | "google";
type SmokeTheme = "light" | "dark";

export type SmokeLoginProps = {
  brand?: string;
  tagline?: string;
  subtagline?: string;
  title?: string;
  subtitle?: string;
  loginLabel?: string;
  loginName?: string;
  loginType?: "email" | "text";
  loginPlaceholder?: string;
  loginAutoComplete?: string;
  submitLabel?: string;
  error?: string;
  onSubmit?: (values: { login: string; password: string }) => void | Promise<void>;
  onProviderSignIn?: (provider: SmokeLoginProvider) => void | Promise<void>;
  showProviders?: boolean;
  forgotPasswordHref?: string;
  signUpHref?: string;
  defaultTheme?: SmokeTheme;
  className?: string;
  footer?: ReactNode;
};

const SMOKE_THEMES: Record<SmokeTheme, Record<string, string>> = {
  light: {
    "--bg": "#efede7",
    "--paper": "#f7f6f2",
    "--sheet": "#e6e3db",
    "--ink": "#141513",
    "--muted": "#6f716b",
    "--line": "#dcd9d0",
    "--field": "#fbfaf7",
    "--accent": "#3f8f00",
    "--btn": "#141513",
    "--btn-ink": "#f7f6f2",
    "--grain-blend": "multiply",
    "--danger": "#b3352b",
  },
  dark: {
    "--bg": "#0c0d0c",
    "--paper": "#121412",
    "--sheet": "#1a1c1a",
    "--ink": "#ecede8",
    "--muted": "#8d908a",
    "--line": "#262925",
    "--field": "#161816",
    "--accent": "#9dff3a",
    "--btn": "#9dff3a",
    "--btn-ink": "#0c0d0c",
    "--grain-blend": "soft-light",
    "--danger": "#f39191",
  },
};

const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .6 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

export function useSmokeRise() {
  const reduce = useReducedMotion();
  return (i: number) => ({
    initial: reduce ? { opacity: 0 } : { opacity: 0, y: 10, filter: "blur(10px)" },
    animate: { opacity: 1, y: 0, filter: "blur(0px)" },
    transition: { duration: 0.9, delay: 0.12 + i * 0.06, ease: [0.22, 1, 0.36, 1] as const },
  });
}

export function SmokeShell({
  brand = "Trackmate",
  defaultTheme = "dark",
  className,
  children,
}: {
  brand?: string;
  tagline?: string;
  subtagline?: string;
  defaultTheme?: SmokeTheme;
  className?: string;
  children: ReactNode;
}) {
  const [theme, setTheme] = useState<SmokeTheme>(defaultTheme);
  const dark = theme === "dark";
  const rise = useSmokeRise();

  return (
    <div
      style={SMOKE_THEMES[theme] as CSSProperties}
      className={cn(
        "relative grid min-h-dvh w-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr] gap-3 overflow-x-clip bg-[var(--bg)] p-3 font-inter text-[var(--ink)] transition-colors duration-700 lg:grid-cols-[1.08fr_1fr] lg:grid-rows-1",
        className,
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-0 opacity-40"
        style={{ backgroundImage: GRAIN, mixBlendMode: "var(--grain-blend)" as CSSProperties["mixBlendMode"] }}
      />

      {/* Left: Trackmate logo cat image */}
      <section
        className={cn(
          "relative z-[1] h-[34dvh] min-h-[240px] max-h-[380px] overflow-hidden rounded-[28px] bg-[#14ec68] shadow-[0_1px_2px_rgb(0_0_0/0.08),0_24px_48px_-24px_rgb(0_0_0/0.35)] ring-1 transition-shadow duration-700 sm:h-[38dvh] lg:h-full lg:min-h-0 lg:max-h-none",
          dark ? "ring-white/10" : "ring-black/5",
        )}
      >
        <img
          src="/logo.jpg"
          alt={`${brand} cat logo`}
          width={736}
          height={736}
          draggable={false}
          className="absolute inset-0 size-full object-cover object-[50%_35%] select-none sm:object-contain sm:object-bottom lg:object-cover lg:object-[52%_50%]"
        />
      </section>

      {/* Right: form surface */}
      <section className="relative z-[1] flex items-center justify-center px-5 py-14 sm:px-10">
        <ThemeSwitch theme={theme} onToggle={() => setTheme(dark ? "light" : "dark")} />
        <div className="w-full max-w-[360px]">
          <motion.p {...rise(0)} className="mb-7 text-[15px] font-semibold tracking-[-0.025em] text-[var(--ink)]">
            {brand}
          </motion.p>
          {children}
        </div>
      </section>
    </div>
  );
}

export function SmokeLogin({
  brand = "Trackmate",
  tagline = "Breathe in. The rest can wait.",
  subtagline = "A quieter way into your work.",
  title = "Welcome back",
  subtitle = "Sign in to pick up where you left off.",
  loginLabel = "Email",
  loginName = "email",
  loginType = "email",
  loginPlaceholder = "you@studio.com",
  loginAutoComplete = "email",
  submitLabel = "Sign in",
  error,
  onSubmit,
  onProviderSignIn,
  showProviders = false,
  forgotPasswordHref = "#",
  signUpHref,
  defaultTheme = "dark",
  className,
  footer,
}: SmokeLoginProps) {
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState<null | "form" | SmokeLoginProvider>(null);
  const rise = useSmokeRise();

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy || !onSubmit) return;
    const data = new FormData(e.currentTarget);
    setBusy("form");
    try {
      await onSubmit({ login: String(data.get(loginName) ?? ""), password: String(data.get("password") ?? "") });
    } finally {
      setBusy(null);
    }
  };

  const provider = async (p: SmokeLoginProvider) => {
    if (busy || !onProviderSignIn) return;
    setBusy(p);
    try {
      await onProviderSignIn(p);
    } finally {
      setBusy(null);
    }
  };

  return (
    <SmokeShell brand={brand} tagline={tagline} subtagline={subtagline} defaultTheme={defaultTheme} className={className}>
      <motion.h1 {...rise(2)} className="text-[34px] font-semibold leading-none tracking-[-0.045em]">
        {title}
      </motion.h1>
      <motion.p {...rise(3)} className="mt-3 text-[15px] text-[var(--muted)]">
        {subtitle}
      </motion.p>

      <form onSubmit={handleSubmit} className="mt-9 space-y-4">
        <motion.div {...rise(4)}>
          <label htmlFor="smoke-login" className="text-[13px] font-medium text-[var(--ink)]">
            {loginLabel}
          </label>
          <input
            id="smoke-login"
            name={loginName}
            type={loginType}
            required
            autoFocus
            autoCapitalize="none"
            spellCheck={false}
            autoComplete={loginAutoComplete}
            placeholder={loginPlaceholder}
            className={smokeFieldCls}
          />
        </motion.div>

        <motion.div {...rise(5)}>
          <div className="flex items-baseline justify-between">
            <label htmlFor="smoke-password" className="text-[13px] font-medium text-[var(--ink)]">
              Password
            </label>
            <a href={forgotPasswordHref} className="text-[12px] text-[var(--muted)] transition-colors hover:text-[var(--ink)]">
              Forgot?
            </a>
          </div>
          <div className="relative">
            <input
              id="smoke-password"
              name="password"
              type={showPw ? "text" : "password"}
              required
              autoComplete="current-password"
              placeholder="••••••••"
              className={cn(smokeFieldCls, "pr-12")}
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? "Hide password" : "Show password"}
              className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-[10px] text-[var(--muted)] transition-colors hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              {showPw ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
            </button>
          </div>
        </motion.div>

        {error ? (
          <p role="alert" className="rounded-[12px] border border-[var(--danger)]/35 bg-[var(--danger)]/10 px-3.5 py-2.5 text-[13px] text-[var(--danger)]">
            {error}
          </p>
        ) : null}

        <motion.div {...rise(6)} className="pt-2">
          <button type="submit" disabled={!!busy} className={smokeSubmitCls}>
            {busy === "form" ? (
              <LoaderCircle className="size-[18px] animate-spin" />
            ) : (
              <>
                {submitLabel}
                <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" />
              </>
            )}
          </button>
        </motion.div>
      </form>

      {showProviders ? (
        <>
          <motion.div {...rise(7)} className="my-7 flex items-center gap-3 text-[12px] text-[var(--muted)]">
            <span className="h-px flex-1 bg-[var(--line)]" />
            Or
            <span className="h-px flex-1 bg-[var(--line)]" />
          </motion.div>

          <motion.div {...rise(8)} className="grid grid-cols-2 gap-3">
            <ProviderButton onClick={() => provider("apple")} busy={busy === "apple"} disabled={!!busy}>
              <AppleIcon className="size-[17px]" /> Apple
            </ProviderButton>
            <ProviderButton onClick={() => provider("google")} busy={busy === "google"} disabled={!!busy}>
              <GoogleIcon className="size-[17px]" /> Google
            </ProviderButton>
          </motion.div>
        </>
      ) : null}

      {signUpHref ? (
        <motion.p {...rise(9)} className="mt-9 text-center text-[13px] text-[var(--muted)]">
          New here?{" "}
          <a href={signUpHref} className="font-medium text-[var(--ink)] underline-offset-4 hover:underline">
            Create an account
          </a>
        </motion.p>
      ) : null}

      {footer ? (
        <motion.div {...rise(10)} className="mt-8 border-t border-[var(--line)] pt-5 text-center text-[13px] text-[var(--muted)]">
          {footer}
        </motion.div>
      ) : null}
    </SmokeShell>
  );
}

export const smokeFieldCls =
  "mt-2 h-12 w-full rounded-[14px] border border-[var(--line)] bg-[var(--field)] px-4 text-[15px] text-[var(--ink)] shadow-[0_1px_2px_rgb(0_0_0/0.04)_inset] outline-none transition-[border-color,box-shadow,background-color] duration-300 placeholder:text-[var(--muted)]/60 focus:border-[var(--accent)] focus:shadow-[0_0_0_4px_color-mix(in_oklab,var(--accent)_18%,transparent)]";

export const smokeSubmitCls =
  "group relative flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--btn)] text-[15px] font-medium text-[var(--btn-ink)] shadow-[0_1px_0_rgb(255_255_255/0.18)_inset,0_1px_2px_rgb(0_0_0/0.2),0_10px_24px_-12px_rgb(0_0_0/0.5)] transition-[transform,background-color,box-shadow] duration-300 [transition-timing-function:cubic-bezier(.22,1,.36,1)] hover:shadow-[0_1px_0_rgb(255_255_255/0.18)_inset,0_1px_2px_rgb(0_0_0/0.2),0_14px_30px_-12px_var(--accent)] active:scale-[0.985] disabled:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]";

function ProviderButton({
  children,
  busy,
  ...props
}: { children: ReactNode; busy: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className="flex h-11 items-center justify-center gap-2 rounded-[14px] border border-[var(--line)] bg-[var(--field)] text-[14px] font-medium shadow-[0_1px_2px_rgb(0_0_0/0.05)] transition-[transform,border-color,background-color] duration-300 hover:border-[var(--muted)]/50 active:scale-[0.98] disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
    >
      {busy ? <LoaderCircle className="size-[17px] animate-spin" /> : children}
    </button>
  );
}

function ThemeSwitch({ theme, onToggle }: { theme: SmokeTheme; onToggle: () => void }) {
  const dark = theme === "dark";
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="absolute right-3 top-3 flex h-9 items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--field)] pl-2.5 pr-3.5 text-[13px] font-medium shadow-[0_1px_2px_rgb(0_0_0/0.05)] transition-[transform,background-color,border-color] duration-300 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] sm:right-6 sm:top-6"
    >
      <span className="relative grid size-4 place-items-center">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={theme}
            initial={{ opacity: 0, rotate: -90, scale: 0.6, filter: "blur(4px)" }}
            animate={{ opacity: 1, rotate: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, rotate: 90, scale: 0.6, filter: "blur(4px)" }}
            transition={{ type: "spring", stiffness: 380, damping: 26 }}
            className="absolute"
          >
            {dark ? <Moon className="size-4" /> : <Sun className="size-4" />}
          </motion.span>
        </AnimatePresence>
      </span>
      {dark ? "Dark" : "Light"}
    </button>
  );
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

function AppleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden fill="currentColor" className={className}>
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </svg>
  );
}
