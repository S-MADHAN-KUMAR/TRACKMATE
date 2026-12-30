import { notFound } from "next/navigation";
import { IssueDetail } from "@/components/issue-detail";
import { teamMetaCached } from "@/lib/cached";
import { AppError } from "@/lib/errors";
import { assertTeam } from "@/lib/services/access";
import { getIssue } from "@/lib/services/issues";
import { requireUser } from "@/lib/session";

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props) {
  return { title: (await params).id.toUpperCase().slice(0, 20) };
}
export default async function IssuePage({ params }: Props) {
  const user = await requireUser();
  const { id } = await params;
  const [data, meta] = await Promise.all([
    getIssue(user, id),
    assertTeam(user, { key: id.split("-")[0] }).then((team) => teamMetaCached(user, team.id)),
  ]).catch((e) => { if (e instanceof AppError) notFound(); throw e; });
  return <IssueDetail key={data.issue.id} data={data} meta={meta} me={{ id: user.id, role: user.role, name: user.name, avatarUrl: user.avatarUrl }} />;
}
