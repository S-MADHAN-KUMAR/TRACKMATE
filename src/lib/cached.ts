import "server-only";
import { unstable_cache } from "next/cache";
import { assertTeam, type Actor } from "./services/access";
import { loadTeamMeta } from "./services/issues";

/** Cleared whenever people, teams, projects or labels change. */
export const META_TAG = "meta";

// The time limit covers changes this server is not told about, such as command-line scripts or another server.
const loadCached = unstable_cache(loadTeamMeta, ["team-meta"], { tags: [META_TAG], revalidate: 300 });

/** A team's people, projects and labels, for display. Access is checked every time and never cached. */
export async function teamMetaCached(user: Actor, teamId: string) {
  await assertTeam(user, { id: teamId });
  return loadCached(teamId);
}
