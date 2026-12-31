import { redirect } from "next/navigation";
import { parseMonthKey } from "@/lib/daily-dates";
import { requireAdmin } from "@/lib/session";

export default async function TeamPerformanceRedirect({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  await requireAdmin();
  const { month: rawMonth } = await searchParams;
  const target = rawMonth ? `/admin/team-performance?month=${parseMonthKey(rawMonth)}` : "/admin/team-performance";
  redirect(target);
}
