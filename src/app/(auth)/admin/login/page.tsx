import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth-forms";
import { getSessionUser } from "@/lib/session";

export const metadata = { title: "Admin sign-in" };
export default async function Page() {
  if ((await getSessionUser())?.role === "admin") redirect("/admin");
  return <SignInForm area="admin" />;
}
