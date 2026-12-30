import { SettingsClient } from "@/components/settings-client";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Settings" };

export default async function Page() {
  const user = await requireUser();
  return <SettingsClient user={{ name: user.name, username: user.username, email: user.email, avatarUrl: user.avatarUrl, gender: user.gender }} />;
}
