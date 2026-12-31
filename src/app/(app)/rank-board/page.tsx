import { RankBoard } from "@/components/rank-board";
import { rankBoardCached } from "@/lib/cached";
import { parseRankPeriod } from "@/lib/ranking";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Rank board" };

export default async function RankBoardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const user = await requireUser();
  const { period: rawPeriod } = await searchParams;
  const period = parseRankPeriod(rawPeriod);
  const boards = await rankBoardCached(user, period);
  return <RankBoard boards={boards} isAdmin={user.role === "admin"} period={period} />;
}
