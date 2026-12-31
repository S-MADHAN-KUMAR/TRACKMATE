import { z } from "zod";
import {
  buildMemberPerformancePdf,
  buildMemberPerformanceWorkbook,
  buildTeamPerformancePdf,
  buildTeamPerformanceWorkbook,
} from "@/lib/performance-export";
import { parseMonthKey } from "@/lib/daily-dates";
import { getTeamPerformance } from "@/lib/services/daily-updates";
import { getSessionUser } from "@/lib/session";
import { uuid } from "@/lib/validation";

const querySchema = z.object({
  format: z.enum(["xlsx", "pdf"]).default("xlsx"),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  teamId: uuid.optional(),
  memberId: uuid.optional(),
});

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-|-$/g, "") || "report";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user || user.mustChangePassword) {
    return Response.json({ error: "Sign in first." }, { status: 401 });
  }

  const sp = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    format: sp.get("format") ?? undefined,
    month: sp.get("month") || undefined,
    teamId: sp.get("teamId") || undefined,
    memberId: sp.get("memberId") || undefined,
  });
  if (!parsed.success) {
    return Response.json({ error: "Invalid export parameters." }, { status: 400 });
  }

  const { format, teamId, memberId } = parsed.data;
  const month = parseMonthKey(parsed.data.month);

  // Strict admin-only authorization for team performance reports.
  if (user.role !== "admin") {
    return Response.json({ error: "Only admins can export team performance reports." }, { status: 403 });
  }

  const report = await getTeamPerformance(user, month, teamId);
  if (teamId && report.teams.length === 0) {
    return Response.json({ error: "Team not found or access denied." }, { status: 404 });
  }

  const meta = { exportedBy: user.name, exportedAt: new Date() };
  const contentType =
    format === "pdf"
      ? "application/pdf"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  if (memberId) {
    const member = report.teams.flatMap((t) => t.members).find((m) => m.id === memberId);
    if (!member) {
      return Response.json({ error: "Member not found in the selected team." }, { status: 404 });
    }
    const buf =
      format === "pdf"
        ? await buildMemberPerformancePdf(member, report.month, meta)
        : await buildMemberPerformanceWorkbook(member, report.month, meta);
    const filename = `trackmate-${slug(member.username)}-${slug(member.teamKey)}-${report.month}.${format}`;
    return new Response(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const buf =
    format === "pdf"
      ? await buildTeamPerformancePdf(report, meta)
      : await buildTeamPerformanceWorkbook(report, meta);
  const scopeSlug = report.teams.length === 1 && teamId ? slug(report.teams[0].key) : "all-teams";
  const filename = `trackmate-team-performance-${scopeSlug}-${report.month}.${format}`;
  return new Response(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
