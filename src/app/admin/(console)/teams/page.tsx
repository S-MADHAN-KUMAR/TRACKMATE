import { TeamsTable } from "@/components/admin";
import { adminTeamsCached } from "@/lib/cached";
import { listUsers } from "@/lib/services/admin";
import { requireAdmin } from "@/lib/session";
export const metadata = { title: "Teams" };
export default async function Page() {
  const user = await requireAdmin();
  const [users, teams] = await Promise.all([listUsers(user), adminTeamsCached(user)]);
  return <TeamsTable teams={teams} people={users.filter((u) => u.active).map(({ id, name }) => ({ id, name }))} />;
}
