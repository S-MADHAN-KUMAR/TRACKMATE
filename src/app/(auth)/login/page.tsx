import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth-forms";
import { getSessionUser } from "@/lib/session";

export const metadata = { title: "Sign in" };
export default async function Page() {
  if (await getSessionUser()) redirect("/");
  return <SignInForm area="team" />;
}
