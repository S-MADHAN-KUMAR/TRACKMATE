import { and, asc, eq, inArray, or } from "drizzle-orm";
import { getDb } from "@/db";
import { teamMembers, teams, users } from "@/db/schema";
import { AppError } from "../errors";
import { uuid } from "../validation";

export type Team = { id: string; key: string; name: string; color: string };
/** `teams` is filled in when the session was already loaded together with its teams, which saves a query. */
export type Actor = { id: string; role: "admin" | "member"; teams?: Team[] };

/** The single rule for team access: admins see every active team, members see the teams they belong to. */
export async function teamsFor(user: Actor): Promise<Team[]> {
  if (user.teams) return user.teams;
  const db = await getDb();
  const mine = db.select({ id: teamMembers.teamId }).from(teamMembers).where(eq(teamMembers.userId, user.id));
  return db.select({ id: teams.id, key: teams.key, name: teams.name, color: teams.color }).from(teams)
    .where(and(eq(teams.archived, false), user.role === "admin" ? undefined : inArray(teams.id, mine)))
    .orderBy(asc(teams.name));
}

/** Same message for "missing" and "not yours", so ids and keys cannot be probed. */
export async function assertTeam(user: Actor, by: { id: string } | { key: string }): Promise<Team> {
  const team = (await teamsFor(user)).find((t) => ("id" in by ? t.id === by.id : t.key === by.key.toUpperCase()));
  if (!team) throw new AppError("That team does not exist or you do not have access to it.");
  return team;
}

/** People who can be assigned work in a team: its active members, plus active admins. */
export async function assignableUsers(teamId: string) {
  const db = await getDb();
  uuid.parse(teamId);
  const members = db.select({ id: teamMembers.userId }).from(teamMembers).where(eq(teamMembers.teamId, teamId));
  return db.select({ id: users.id, name: users.name, username: users.username }).from(users)
    .where(and(eq(users.active, true), or(eq(users.role, "admin"), inArray(users.id, members))))
    .orderBy(asc(users.name));
}
