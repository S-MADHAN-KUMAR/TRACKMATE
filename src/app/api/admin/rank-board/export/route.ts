import { z } from "zod";
import { buildRankPdf, buildRankWorkbook } from "@/lib/rank-export";
import { getRankBoard } from "@/lib/services/access";
import { getSessionUser } from "@/lib/session";
import { uuid } from "@/lib/validation";

const querySchema = z.object({
  format: z.enum(["xlsx", "pdf"]).default("xlsx"),
  period: z.enum(["all", "90d", "30d"]).default("all"),
  teamId: uuid.optional(),
});

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user || user.mustChangePassword) {
    return Response.json({ error: "Sign in first." }, { status: 401 });
  }
  if (user.role !== "admin") {
    return Response.json({ error: "Only admins can export performance reports." }, { status: 403 });
  }

  const sp = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    format: sp.get("format") ?? undefined,
    period: sp.get("period") ?? undefined,
    teamId: sp.get("teamId") || undefined,
  });
  if (!parsed.success) {
    return Response.json({ error: "Invalid export parameters." }, { status: 400 });
  }

  const { format, period, teamId } = parsed.data;
  const allBoards = await getRankBoard(user, period);
  const boards = teamId ? allBoards.filter((b) => b.id === teamId) : allBoards;
  if (teamId && boards.length === 0) {
    return Response.json({ error: "Team not found." }, { status: 404 });
  }

  const exportedAt = new Date();
  const dateStamp = exportedAt.toISOString().slice(0, 10);
  const scopeSlug =
    boards.length === 1 && teamId ? boards[0].key.toLowerCase().replace(/[^a-z0-9_-]/g, "") : "all-teams";
  const filename = `trackmate-top-performers-${scopeSlug}-${period}-${dateStamp}.${format}`;

  const options = { period, exportedBy: user.name, exportedAt };

  if (format === "pdf") {
    const buffer = await buildRankPdf(boards, options);
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const buffer = await buildRankWorkbook(boards, options);
  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
