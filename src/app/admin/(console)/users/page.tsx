import { UsersTable } from "@/components/admin";
import { adminTeamsCached } from "@/lib/cached";
import { listUsers } from "@/lib/services/admin";
import { requireAdmin } from "@/lib/session";
export const metadata = { title: "People" };
export default async function Page() {
  const user = await requireAdmin();
  const [users, teams] = await Promise.all([listUsers(user), adminTeamsCached(user)]);
  return <UsersTable users={users} teams={teams.map((t) => ({ id: t.id, name: t.archived ? `${t.name} (archived)` : t.name }))} meId={user.id} />;
}
