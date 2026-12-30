import { Shell } from "@/components/shell";
import { inboxCached, unreadCountCached } from "@/lib/cached";
import { teamsFor } from "@/lib/services/access";
import { requireUser } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const teams = await teamsFor(user);
  const teamIds = teams.map((t) => t.id);
  const unread = unreadCountCached(user, teamIds).catch(() => 0);
  const notices = inboxCached(user).catch(() => []);
  return (
    <Shell
      user={{ name: user.name, username: user.username, email: user.email, role: user.role, avatarUrl: user.avatarUrl }}
      unread={unread}
      notices={notices}
      teams={teams}
    >
      {children}
    </Shell>
  );
}
