import { redirect } from "next/navigation";
import { DailyUpdatesClient } from "@/components/daily-updates-client";
import { myDailyUpdatesCached } from "@/lib/cached";
import { formatUtcDateKey } from "@/lib/daily-dates";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Daily updates" };

export default async function DailyUpdatesPage() {
  const user = await requireUser();
  if (user.role === "admin") redirect("/admin/team-performance");
  const updates = await myDailyUpdatesCached(user);
  const todayKey = formatUtcDateKey(new Date());
  return (
    <DailyUpdatesClient
      initialUpdates={updates}
      todayKey={todayKey}
      accentColor="#16a34a"
    />
  );
}
