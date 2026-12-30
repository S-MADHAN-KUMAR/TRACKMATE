import { Labels } from "@/components/admin";
import { adminLabelsCached } from "@/lib/cached";
import { requireAdmin } from "@/lib/session";
export const metadata = { title: "Labels" };
export default async function Page() {
  return <Labels labels={await adminLabelsCached(await requireAdmin())} />;
}
