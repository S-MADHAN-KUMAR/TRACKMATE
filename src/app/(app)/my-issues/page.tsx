import { MyIssues } from "@/components/issue-views";
import { myOpenIssuesCached } from "@/lib/cached";
import { teamsFor } from "@/lib/services/access";
import { requireUser } from "@/lib/session";

export const metadata = { title: "My issues" };

export default async function MyIssuesPage() {
  const user = await requireUser();
  const [issues, teams] = await Promise.all([myOpenIssuesCached(user), teamsFor(user)]);
  const emptyMsg = teams.length
    ? "Nothing is assigned to you right now. Open a team to pick something up."
    : user.role === "admin"
      ? "Create your first team in the admin console to get started."
      : "You are not in a team yet. Ask your admin to add you.";
  return <MyIssues issues={issues} emptyMsg={emptyMsg} />;
}
