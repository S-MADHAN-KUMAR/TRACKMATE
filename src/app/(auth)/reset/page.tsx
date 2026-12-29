import { ResetForm } from "@/components/auth-forms";
import { SmokeShell } from "@/components/ui/smoke-login";

export const metadata = { title: "Set a new password" };
export default function Page() {
  return (
    <SmokeShell brand="Trackmate" tagline="Fresh start, same calm workspace." subtagline="Pick something strong and memorable.">
      <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.04em]">Set a new password</h1>
      <p className="mt-2.5 mb-8 text-[15px] text-[var(--muted)]">Enter a new password of at least 10 characters.</p>
      <ResetForm />
    </SmokeShell>
  );
}
