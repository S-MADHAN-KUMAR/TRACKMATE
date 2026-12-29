import { redirect } from "next/navigation";
import { ChangePasswordForm } from "@/components/auth-forms";
import { SmokeShell } from "@/components/ui/smoke-login";
import { requireSession } from "@/lib/session";

export const metadata = { title: "Choose your password" };
export default async function Page() {
  const user = await requireSession();
  if (!user.mustChangePassword) redirect("/settings");
  return (
    <SmokeShell brand="Trackmate" tagline="Welcome to the team." subtagline="Set your own password before stepping inside.">
      <h1 className="text-[32px] font-semibold leading-tight tracking-[-0.04em]">Choose your own password</h1>
      <p className="mt-2.5 mb-8 text-[15px] text-[var(--muted)]">You signed in with a temporary password. Replace it to continue.</p>
      <ChangePasswordForm smoke then={user.role === "admin" ? "/admin" : "/"} />
    </SmokeShell>
  );
}
