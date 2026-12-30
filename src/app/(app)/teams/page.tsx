import { YourTeams } from "@/components/your-teams";
import { listYourTeams } from "@/lib/services/access";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Your teams" };

export default async function YourTeamsPage() {
  const user = await requireUser();
  const teams = await listYourTeams(user);
  return <YourTeams teams={teams} isAdmin={user.role === "admin"} />;
}
