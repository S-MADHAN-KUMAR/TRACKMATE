import { searchIssues } from "@/lib/services/issues";
import { getSessionUser } from "@/lib/session";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user || user.mustChangePassword) return Response.json({ error: "Sign in first." }, { status: 401 });
  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 200);
  return Response.json(await searchIssues(user, q), { headers: { "Cache-Control": "no-store" } });
}
