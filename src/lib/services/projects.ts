import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "@/db";
import { issues, projects, teams } from "@/db/schema";
import { AppError } from "../errors";
import { projectSchema, uuid } from "../validation";
import { assertTeam, teamsFor, type Actor } from "./access";

export async function listProjects(user: Actor) {
  const ids = (await teamsFor(user)).map((t) => t.id);
  if (!ids.length) return [];
  const db = await getDb();
  return db.select({
    id: projects.id, name: projects.name, description: projects.description, status: projects.status, targetDate: projects.targetDate,
    teamId: projects.teamId, teamKey: teams.key, teamName: teams.name,
    // Canceled work counts neither for nor against progress.
    total: sql<number>`count(${issues.id}) filter (where ${issues.status} <> 'canceled')::int`,
    done: sql<number>`count(${issues.id}) filter (where ${issues.status} = 'done')::int`,
  }).from(projects).innerJoin(teams, eq(teams.id, projects.teamId)).leftJoin(issues, eq(issues.projectId, projects.id))
    .where(inArray(projects.teamId, ids)).groupBy(projects.id, teams.id).orderBy(asc(projects.status), asc(projects.name));
}

export async function saveProject(user: Actor, id: string | null, raw: z.input<typeof projectSchema>) {
  const input = projectSchema.parse(raw);
  await assertTeam(user, { id: input.teamId });
  if (user.role !== "admin") throw new AppError("Only admins can create or edit projects.");
  const db = await getDb();
  if (!id) return void (await db.insert(projects).values(input));
  // A project stays in its team: moving it would strand its issues.
  const { teamId, ...fields } = input;
  const rows = await db.update(projects).set(fields).where(and(eq(projects.id, uuid.parse(id)), eq(projects.teamId, teamId))).returning();
  if (!rows.length) throw new AppError("That project does not exist.");
}

export async function deleteProject(user: Actor, id: string) {
  const db = await getDb();
  const [project] = await db.select().from(projects).where(eq(projects.id, uuid.parse(id)));
  if (!project) throw new AppError("That project does not exist.");
  await assertTeam(user, { id: project.teamId });
  if (user.role !== "admin") throw new AppError("Only an admin can delete a project.");
  await db.delete(projects).where(eq(projects.id, id));
}
