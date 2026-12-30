import { RankBoard } from "@/components/rank-board";
import { getRankBoard } from "@/lib/services/access";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Rank board" };

export default async function RankBoardPage() {
  const user = await requireUser();
  const boards = await getRankBoard(user);
  return <RankBoard boards={boards} isAdmin={user.role === "admin"} />;
}
