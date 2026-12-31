import { TeamPerformanceClient } from "@/components/team-performance-client";
import { teamPerformanceCached } from "@/lib/cached";
import { parseMonthKey } from "@/lib/daily-dates";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Team performance" };

export default async function AdminTeamPerformancePage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const user = await requireAdmin();
  const { month: rawMonth } = await searchParams;
  const month = parseMonthKey(rawMonth);
  const report = await teamPerformanceCached(user, month);
  return (
    <TeamPerformanceClient
      report={report}
      isAdmin
      viewerId={user.id}
      basePath="/admin/team-performance"
    />
  );
}
