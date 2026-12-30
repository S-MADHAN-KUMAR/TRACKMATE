import { YourTeams } from "@/components/your-teams";
import { yourTeamsCached } from "@/lib/cached";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Your teams" };

export default async function YourTeamsPage() {
  const user = await requireUser();
  const teams = await yourTeamsCached(user);
  return <YourTeams teams={teams} isAdmin={user.role === "admin"} />;
}
