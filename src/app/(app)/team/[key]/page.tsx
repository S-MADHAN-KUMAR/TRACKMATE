import { notFound } from "next/navigation";
import { TeamView } from "@/components/issue-views";
import { teamMetaCached } from "@/lib/cached";
import { PAGE_SIZE } from "@/lib/constants";
import { AppError } from "@/lib/errors";
import { assertTeam } from "@/lib/services/access";
import { listByStatus } from "@/lib/services/issues";
import { requireUser } from "@/lib/session";

type Props = { params: Promise<{ key: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props) {
  return { title: (await params).key.toUpperCase().slice(0, 6) };
}

export default async function TeamPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const { key } = await params;
  const raw = await searchParams;
  const one = (k: string) => (typeof raw[k] === "string" ? raw[k] : undefined);
  const team = await assertTeam(user, { key }).catch((e) => { if (e instanceof AppError) notFound(); throw e; });
  const filters = { assignee: one("assignee"), priority: one("priority"), label: one("label"), project: one("project"), q: one("q") };
  const limit = Math.min(500, Math.max(PAGE_SIZE, Math.trunc(Number(one("limit"))) || PAGE_SIZE));
  const [columns, meta] = await Promise.all([listByStatus(user, team.id, filters, limit), teamMetaCached(user, team.id)]);
  return <TeamView columns={columns} meta={meta} teamId={team.id} teamName={team.name} teamColor={team.color} />;
}
