import { RankBoard } from "@/components/rank-board";
import { rankBoardCached } from "@/lib/cached";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Rank board" };

export default async function RankBoardPage() {
  const user = await requireUser();
  const boards = await rankBoardCached(user);
  return <RankBoard boards={boards} isAdmin={user.role === "admin"} />;
}
