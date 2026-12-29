"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { motion } from "motion/react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { changePassword, requestReset, resetPassword, signIn } from "@/app/actions";
import type { Result } from "@/lib/errors";
import { SmokeLogin, smokeFieldCls, smokeSubmitCls, useSmokeRise } from "./ui/smoke-login";
import { Field, Form } from "./ui";

function useError() {
  const [error, setError] = useState("");
  const attempt = async <T,>(p: Promise<Result<T>>) => {
    setError("");
    try {
      const r = await p;
      if (r && !r.ok) setError(r.error);
      return r?.ok ? { data: r.data } : undefined;
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    }
  };
  return { error, setError, attempt };
}

const Problem = ({ text }: { text: string }) =>
  text ? (
    <p role="alert" className="rounded-xl border border-[var(--danger)]/35 bg-[var(--danger)]/10 px-3.5 py-2.5 text-[13px] text-[var(--danger)]">
      {text}
    </p>
  ) : null;

const val = (d: FormData, k: string) => String(d.get(k) ?? "");

export function SignInForm({ area }: { area: "team" | "admin" }) {
  const { error, attempt } = useError();
  const isAdmin = area === "admin";
  return (
    <SmokeLogin
      brand="Trackmate"
      tagline={isAdmin ? "Quiet control over your workspace." : "Breathe in. The rest can wait."}
      subtagline={isAdmin ? "People, teams, labels and access in one calm place." : "A quieter way into your work."}
      title={isAdmin ? "Admin sign-in" : "Welcome back"}
      subtitle={isAdmin ? "Manage people, teams and access." : "Sign in to pick up where you left off."}
      loginLabel="Username or email"
      loginName="login"
      loginType="text"
      loginPlaceholder={isAdmin ? "admin@company.com" : "you@company.com"}
      loginAutoComplete="username"
      submitLabel="Sign in"
      forgotPasswordHref={isAdmin ? "/forgot?from=admin" : "/forgot"}
      error={error}
      onSubmit={async ({ login, password }) => {
        await attempt(signIn(area, login, password));
      }}
      footer={
        isAdmin ? (
          <p>
            Not an admin?{" "}
            <Link href="/login" className="font-medium text-[var(--ink)] underline-offset-4 hover:underline">
              Team sign-in
            </Link>
          </p>
        ) : (
          <div className="space-y-1.5">
            <p>Need an account? Ask your admin to add you.</p>
            <p>
              Managing the workspace?{" "}
              <Link href="/admin/login" className="font-medium text-[var(--ink)] underline-offset-4 hover:underline">
                Admin sign-in
              </Link>
            </p>
          </div>
        )
      }
    />
  );
}

export function ForgotForm({ admin }: { admin: boolean }) {
  const { error, attempt } = useError();
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const rise = useSmokeRise();
  const backHref = admin ? "/admin/login" : "/login";

  if (sent) {
    return (
      <div className="space-y-5">
        <p role="status" className="rounded-[14px] border border-[var(--line)] bg-[var(--field)] p-4 text-[14px] leading-relaxed text-[var(--ink)]">
          If that account exists, an admin can now see your request. They will send you a link to set a new password.
        </p>
        <Link href={backHref} className={smokeSubmitCls}>
          Back to sign in
        </Link>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const d = new FormData(e.currentTarget);
    setBusy(true);
    try {
      if (await attempt(requestReset(val(d, "login")))) setSent(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <motion.div {...rise(4)}>
        <label htmlFor="forgot-login" className="text-[13px] font-medium text-[var(--ink)]">
          Username or email
        </label>
        <input
          id="forgot-login"
          name="login"
          type="text"
          required
          autoFocus
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="username"
          placeholder="you@company.com"
          className={smokeFieldCls}
        />
      </motion.div>
      <Problem text={error} />
      <motion.div {...rise(5)} className="pt-1">
        <button type="submit" disabled={busy} className={smokeSubmitCls}>
          {busy ? <LoaderCircle className="size-[18px] animate-spin" /> : <>Ask for a reset <ArrowRight className="size-4" /></>}
        </button>
      </motion.div>
      <div className="pt-2 text-center">
        <Link href={backHref} className="text-[13px] font-medium text-[var(--muted)] transition-colors hover:text-[var(--ink)]">
          Back to sign in
        </Link>
      </div>
      {admin ? (
        <p className="border-t border-[var(--line)] pt-4 text-[12.5px] leading-relaxed text-[var(--muted)]">
          Only admin and locked out? On the computer that runs Trackmate, run{" "}
          <code className="rounded bg-[var(--sheet)] px-1.5 py-0.5 text-[var(--ink)]">npm run admin:reset</code> to get a temporary password.
        </p>
      ) : null}
    </form>
  );
}

function SmokeNewPassword() {
  return (
    <>
      <div>
        <label htmlFor="next-pw" className="text-[13px] font-medium text-[var(--ink)]">
          New password
        </label>
        <input
          id="next-pw"
          name="next"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
          placeholder="At least 10 characters"
          className={smokeFieldCls}
        />
      </div>
      <div>
        <label htmlFor="again-pw" className="text-[13px] font-medium text-[var(--ink)]">
          Repeat new password
        </label>
        <input
          id="again-pw"
          name="again"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
          placeholder="Repeat your new password"
          className={smokeFieldCls}
        />
      </div>
    </>
  );
}

const MISMATCH = "The two new passwords don’t match.";

export function ResetForm() {
  const { error, setError, attempt } = useError();
  const [token, setToken] = useState<string>();
  const [role, setRole] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setToken(location.hash.slice(1));
    history.replaceState(null, "", "/reset");
  }, []);

  if (role) {
    return (
      <div className="space-y-5">
        <p role="status" className="rounded-[14px] border border-[var(--line)] bg-[var(--field)] p-4 text-[14px] text-[var(--ink)]">
          Your new password is set.
        </p>
        <Link className={smokeSubmitCls} href={role === "admin" ? "/admin/login" : "/login"}>
          Sign in <ArrowRight className="size-4" />
        </Link>
      </div>
    );
  }

  if (token === "") {
    return (
      <div className="space-y-5">
        <p className="text-[14px] leading-relaxed text-[var(--muted)]">
          This link is incomplete. Open the full link you were sent, or ask for a new one.
        </p>
        <Link className={smokeSubmitCls} href="/forgot">
          Ask for a reset
        </Link>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const d = new FormData(e.currentTarget);
    if (val(d, "next") !== val(d, "again")) return setError(MISMATCH);
    setBusy(true);
    try {
      const r = await attempt(resetPassword(token ?? "", val(d, "next")));
      if (r) setRole(r.data);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <SmokeNewPassword />
      <Problem text={error} />
      <div className="pt-2">
        <button type="submit" disabled={busy} className={smokeSubmitCls}>
          {busy ? <LoaderCircle className="size-[18px] animate-spin" /> : "Set password"}
        </button>
      </div>
    </form>
  );
}

export function ChangePasswordForm({ then, smoke }: { then?: string; smoke?: boolean }) {
  const { error, setError, attempt } = useError();
  const [done, setDone] = useState(0);
  const [busy, setBusy] = useState(false);

  if (smoke) {
    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (busy) return;
      const d = new FormData(e.currentTarget);
      if (val(d, "next") !== val(d, "again")) return setError(MISMATCH);
      setBusy(true);
      try {
        if (!(await attempt(changePassword(val(d, "current"), val(d, "next"))))) return;
        if (then) location.assign(then);
        else setDone((x) => x + 1);
      } finally {
        setBusy(false);
      }
    };
    return (
      <form key={done} onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="cur-pw" className="text-[13px] font-medium text-[var(--ink)]">
            Current password
          </label>
          <input id="cur-pw" name="current" type="password" autoComplete="current-password" required className={smokeFieldCls} />
        </div>
        <SmokeNewPassword />
        <Problem text={error} />
        <div className="pt-2">
          <button type="submit" disabled={busy} className={smokeSubmitCls}>
            {busy ? <LoaderCircle className="size-[18px] animate-spin" /> : "Change password"}
          </button>
        </div>
      </form>
    );
  }

  return (
    <Form
      key={done}
      submit="Change password"
      onSubmit={async (d) => {
        if (val(d, "next") !== val(d, "again")) return setError(MISMATCH);
        if (!(await attempt(changePassword(val(d, "current"), val(d, "next"))))) return;
        if (then) location.assign(then);
        else setDone((x) => x + 1);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Current password" name="current" type="password" autoComplete="current-password" required />
        </div>
        <Field label="New password" name="next" type="password" autoComplete="new-password" minLength={10} required hint="At least 10 characters." />
        <Field label="Repeat new password" name="again" type="password" autoComplete="new-password" minLength={10} required />
      </div>
      <Problem text={error} />
      {done > 0 ? <p role="status" className="text-sm font-medium text-[var(--fy-text)]">Password changed. Other devices have been signed out.</p> : null}
    </Form>
  );
}
