import { teamMetaCached } from "@/lib/cached";
import { getSessionUser } from "@/lib/session";
import { uuid } from "@/lib/validation";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user || user.mustChangePassword) return Response.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  const meta = uuid.safeParse(id).success ? await teamMetaCached(user, id).catch(() => null) : null;
  return meta ? Response.json(meta, { headers: { "Cache-Control": "no-store" } }) : Response.json({ error: "Not found." }, { status: 404 });
}
