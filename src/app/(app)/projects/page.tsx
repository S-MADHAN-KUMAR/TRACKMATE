import { Projects } from "@/components/projects";
import { projectsCached } from "@/lib/cached";
import { teamsFor } from "@/lib/services/access";
import { requireUser } from "@/lib/session";
import { redirect } from "next/navigation";

export const metadata = { title: "Projects" };
export default async function Page() {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/");
  const [projects, teams] = await Promise.all([projectsCached(user), teamsFor(user)]);
  return <Projects projects={projects} teams={teams.map(({ id, name }) => ({ id, name }))} isAdmin={user.role === "admin"} />;
}
