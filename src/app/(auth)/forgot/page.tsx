import { ForgotForm } from "@/components/auth-forms";
import { SmokeShell } from "@/components/ui/smoke-login";

export const metadata = { title: "Forgot password" };
export default async function Page({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const admin = (await searchParams).from === "admin";
  return (
    <SmokeShell brand="Trackmate" tagline="Locked out? No stress." subtagline="We’ll get a fresh link to your admin right away.">
      <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.04em]">Forgot your password?</h1>
      <p className="mt-2.5 mb-8 text-[15px] text-[var(--muted)]">Tell us who you are and an admin will send you a reset link.</p>
      <ForgotForm admin={admin} />
    </SmokeShell>
  );
}
