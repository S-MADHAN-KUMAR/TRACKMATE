import { DashboardClient } from "@/components/dashboard";
import { dashboardCached } from "@/lib/cached";
import { teamsFor } from "@/lib/services/access";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Dashboard" };

export default async function Home() {
  const user = await requireUser();
  const [data, teams] = await Promise.all([dashboardCached(user), teamsFor(user)]);
  return (
    <DashboardClient
      stats={data.stats}
      bars={data.bars}
      nextIssue={data.nextIssue}
      projects={data.projects}
      teamMembers={data.teamMembers}
      teams={teams.map(({ id, key, name }) => ({ id, key, name }))}
      isAdmin={user.role === "admin"}
    />
  );
}
