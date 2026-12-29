import { Labels } from "@/components/admin";
import { listLabels } from "@/lib/services/admin";
import { requireAdmin } from "@/lib/session";
export const metadata = { title: "Labels" };
export default async function Page() {
  return <Labels labels={await listLabels(await requireAdmin())} />;
}
