import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { runMigrations } from "@/db/migrate";
import { teams, users } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import type { Actor } from "@/lib/services/access";
import * as admin from "@/lib/services/admin";
import * as auth from "@/lib/services/auth";
import * as issues from "@/lib/services/issues";
import * as projects from "@/lib/services/projects";

let root: Actor, ann: Actor, bob: Actor, eng: string, ops: string;
const blank = { description: "", status: "todo" as const, priority: 0, assigneeId: null, projectId: null, dueDate: null, labelIds: [] };
const idOf = async (username: string) => (await (await getDb()).select().from(users).where(eq(users.username, username)))[0].id;
const add = (username: string, teamIds: string[]) =>
  admin.createUser(root, { username, email: `${username}@example.com`, name: username, role: "member", teamIds }, "temporary-pass");

beforeAll(async () => {
  await runMigrations();
  const db = await getDb();
  const [r] = await db.insert(users).values({
    username: "root", email: "root@example.com", name: "Root", role: "admin", passwordHash: await hashPassword("root-password"),
  }).returning();
  root = r;
  for (const key of ["ENG", "OPS"]) await admin.saveTeam(root, null, { name: key, key, color: "#2f7d5b", memberIds: [] });
  const all = await db.select().from(teams);
  eng = all.find((t) => t.key === "ENG")!.id;
  ops = all.find((t) => t.key === "OPS")!.id;
  await add("ann", [eng]);
  await add("bob", [ops]);
  ann = { id: await idOf("ann"), role: "member" };
  bob = { id: await idOf("bob"), role: "member" };
});

describe("passwords and sessions", () => {
  it("hashes with a salt and verifies", async () => {
    const [a, b] = await Promise.all([hashPassword("same-password"), hashPassword("same-password")]);
    expect(a).not.toBe(b);
    expect(await verifyPassword("same-password", a)).toBe(true);
    expect(await verifyPassword("other-password", a)).toBe(false);
  });

  it("signs in by username or email, ignoring case", async () => {
    expect((await auth.authenticate("ROOT", "root-password", "1")).id).toBe(root.id);
    expect((await auth.authenticate("root@Example.com", "root-password", "1")).id).toBe(root.id);
  });

  it("blocks repeated guesses, even with the right password afterwards", async () => {
    for (let i = 0; i < 8; i++) await expect(auth.authenticate("bob", "nope", "9")).rejects.toThrow("Wrong username");
    await expect(auth.authenticate("bob", "temporary-pass", "9")).rejects.toThrow("Too many attempts");
  });

  it("resets with a single-use link that ends old sessions", async () => {
    await add("cat", []);
    const id = await idOf("cat");
    const { token: session } = await auth.createSession({ id, role: "member" });
    await auth.requestReset("cat", "1");
    await auth.requestReset("nobody", "1");
    expect((await admin.overview(root)).requests.map((r) => r.username)).toEqual(["cat"]);
    const { token } = await admin.issueResetLink(root, id);
    expect((await admin.overview(root)).requests).toEqual([]);
    await auth.resetPassword(token, "brand-new-pass", "1");
    expect(await auth.findSessionUser(session)).toBeNull();
    await expect(auth.resetPassword(token, "another-pass-1", "1")).rejects.toThrow("already used");
    expect((await auth.authenticate("cat", "brand-new-pass", "1")).id).toBe(id);
  });

  it("deactivating a user ends their session and blocks sign-in", async () => {
    await add("dan", []);
    const id = await idOf("dan");
    const { token } = await auth.createSession({ id, role: "member" });
    await admin.updateUser(root, id, { name: "dan", email: "dan@example.com", role: "member", active: false, teamIds: [] });
    expect(await auth.findSessionUser(token)).toBeNull();
    await expect(auth.authenticate("dan", "temporary-pass", "1")).rejects.toThrow("Wrong username");
  });
});

describe("admin rules", () => {
  it("refuses members", async () => {
    await expect(admin.listUsers(ann)).rejects.toThrow("Only admins");
    await expect(admin.issueResetLink(ann, root.id)).rejects.toThrow("Only admins");
    await expect(admin.saveTeam(ann, eng, { name: "x", key: "ENG", color: "#2f7d5b", memberIds: [] })).rejects.toThrow("Only admins");
    await expect(projects.saveProject(ann, null, { teamId: eng, name: "x", description: "", status: "planned", targetDate: null })).rejects.toThrow("Only admins");
  });
  it("stops an admin from locking themselves out", async () => {
    await expect(admin.updateUser(root, root.id, { name: "Root", email: "root@example.com", role: "member", active: true, teamIds: [] }))
      .rejects.toThrow("your own admin access");
  });
  it("rejects duplicate usernames and emails", async () => {
    await expect(add("ANN", [])).rejects.toThrow("username is taken");
    await expect(admin.createUser(root, { username: "ann2", email: "Ann@example.com", name: "x", role: "member", teamIds: [] })).rejects.toThrow("already in use");
  });
});

describe("issues", () => {
  it("numbers concurrent issues without gaps or duplicates", async () => {
    const made = await Promise.all(Array.from({ length: 10 }, (_, i) => issues.createIssue(ann, { teamId: eng, title: `Parallel ${i}`, ...blank })));
    expect(made.map((m) => Number(m.identifier.split("-")[1])).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("keeps teams private from people outside them", async () => {
    const { issue } = await issues.getIssue(ann, "ENG-1");
    await issues.addComment(ann, issue.id, "private");
    const { comments } = await issues.getIssue(ann, "ENG-1");
    for (const attempt of [
      () => issues.getIssue(bob, "ENG-1"),
      () => issues.updateIssue(bob, issue.id, { title: "hacked" }),
      () => issues.addComment(bob, issue.id, "hi"),
      () => issues.deleteComment(bob, comments[0].id),
      () => issues.deleteIssue(bob, issue.id),
      () => issues.listByStatus(bob, eng, {}),
      () => issues.teamMeta(bob, eng),
      () => issues.createIssue(bob, { teamId: eng, title: "x", ...blank }),
      () => projects.saveProject(bob, null, { teamId: eng, name: "x", description: "", status: "planned", targetDate: null }),
    ]) await expect(attempt()).rejects.toThrow("do not have access");
    expect(await issues.searchIssues(bob, "parallel")).toEqual([]);
    expect((await issues.searchIssues(root, "paral")).length).toBe(10);
  });

  it("rejects an assignee from outside the team", async () => {
    const { issue } = await issues.getIssue(ann, "ENG-2");
    await expect(issues.updateIssue(ann, issue.id, { assigneeId: bob.id })).rejects.toThrow("not in this team");
  });

  it("assigns, notifies, mentions and logs", async () => {
    const { identifier } = await issues.createIssue(root, { teamId: eng, title: "Fix login", ...blank, assigneeId: ann.id });
    const { issue } = await issues.getIssue(root, identifier);
    await issues.addComment(root, issue.id, "Please look, @ann. cc mail@bob");
    await issues.updateIssue(root, issue.id, { status: "done", priority: 1 });
    expect((await issues.inbox(ann)).map((n) => n.text).sort()).toEqual(["assigned you", "mentioned you", "moved this to Done"]);
    expect(await issues.unreadCount(ann, [eng])).toBe(3);
    await issues.markRead(ann, issue.id);
    expect(await issues.unreadCount(ann, [eng])).toBe(0);
    expect(await issues.inbox(bob)).toEqual([]);
    expect((await issues.getIssue(ann, identifier)).activity.map((a) => a.text)).toContain("moved it from Todo to Done");
  });

  it("filters, orders and limits columns", async () => {
    const col = async (f: issues.Filters, n?: number) => (await issues.listByStatus(ann, eng, f, n)).find((c) => c.status === "todo")!;
    expect((await col({}, 3)).issues.length).toBe(3);
    expect((await col({}, 3)).total).toBe(10);
    expect((await col({ q: "parallel 7" })).issues.map((i) => i.title)).toEqual(["Parallel 7"]);
    expect((await col({ assignee: "me" })).total).toBe(0);
    const last = (await col({})).issues.at(-1)!;
    await issues.updateIssue(ann, last.id, { sortOrder: -1e15 });
    expect((await col({})).issues[0].id).toBe(last.id);
  });

  it("lets only the creator or an admin delete", async () => {
    const { identifier } = await issues.createIssue(root, { teamId: eng, title: "Root's", ...blank });
    const { issue } = await issues.getIssue(ann, identifier);
    await expect(issues.deleteIssue(ann, issue.id)).rejects.toThrow("Only the person");
    await issues.deleteIssue(root, issue.id);
  });
});
