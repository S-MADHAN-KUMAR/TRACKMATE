import { Shell } from "@/components/shell";
import { teamsFor } from "@/lib/services/access";
import { getShellSummary } from "@/lib/services/dashboard";
import { inbox, unreadCount } from "@/lib/services/issues";
import { requireUser } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const teams = await teamsFor(user);
  const teamIds = teams.map((t) => t.id);
  const unread = unreadCount(user, teamIds).catch(() => 0);
  const notices = inbox(user).catch(() => []);
  const summary = getShellSummary(teamIds).catch(() => ({ open: 0, pct: 0 }));
  return (
    <Shell
      user={{ name: user.name, username: user.username, email: user.email, role: user.role, avatarUrl: user.avatarUrl }}
      unread={unread}
      notices={notices}
      summary={summary}
      teams={teams}
    >
      {children}
    </Shell>
  );
}
