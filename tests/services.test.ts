import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { runMigrations } from "@/db/migrate";
import { issues as issuesTable, teams, users } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/lib/crypto";
import { getRankBoard, listYourTeams, type Actor } from "@/lib/services/access";
import * as admin from "@/lib/services/admin";
import * as auth from "@/lib/services/auth";
import * as issues from "@/lib/services/issues";
import { DEFAULT_AVATARS, FEMALE_AVATARS, MALE_AVATARS } from "@/lib/theme";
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

  it("scopes your teams strictly to the teams a member belongs to", async () => {
    const annTeams = await listYourTeams(ann);
    expect(annTeams.map((t) => t.key)).toEqual(["ENG"]);
    expect(annTeams[0].members.map((m) => m.username)).toEqual(["root", "ann"]);
    expect(annTeams[0].members.find((m) => m.username === "ann")).toMatchObject({ open: 0, done: 1 });

    const bobTeams = await listYourTeams(bob);
    expect(bobTeams.map((t) => t.key)).toEqual(["OPS"]);
    expect(bobTeams[0].members.map((m) => m.username)).toEqual(["root", "bob"]);

    const rootTeams = await listYourTeams(root);
    expect(rootTeams.map((t) => t.key)).toEqual(["ENG", "OPS"]);
    expect(rootTeams.find((t) => t.key === "ENG")?.members.map((m) => m.username)).toEqual(["root", "ann"]);
    expect(rootTeams.find((t) => t.key === "OPS")?.members.map((m) => m.username)).toEqual(["root", "bob"]);

    // Deactivated members are excluded from the team lanyard rail.
    await add("eve", [eng]);
    const eveId = await idOf("eve");
    expect((await listYourTeams(ann))[0].members.map((m) => m.username)).toEqual(["root", "ann", "eve"]);
    await admin.updateUser(root, eveId, { name: "eve", email: "eve@example.com", role: "member", active: false, teamIds: [eng] });
    expect((await listYourTeams(ann))[0].members.map((m) => m.username)).toEqual(["root", "ann"]);
    // Admins added explicitly to team_members are not duplicated.
    await admin.saveTeam(root, eng, { name: "ENG", key: "ENG", color: "#2f7d5b", memberIds: [root.id, ann.id] });
    expect((await listYourTeams(ann))[0].members.map((m) => m.username)).toEqual(["root", "ann"]);
    await admin.saveTeam(root, eng, { name: "ENG", key: "ENG", color: "#2f7d5b", memberIds: [ann.id] });
  });

  it("ranks team members with 4-pillar composite score, strictly scoped per team", async () => {
    await add("fay", [eng]);
    await add("sam", [eng]);
    const fayId = await idOf("fay");
    const samId = await idOf("sam");

    // fay closes 2 fast issues (higher weighted impact & Bayesian speed/quality)
    for (const title of ["Fast fix", "Second fix"]) {
      const created = await issues.createIssue(root, { teamId: eng, title, ...blank, assigneeId: fayId });
      const row = (await issues.getIssue(root, created.identifier)).issue;
      await issues.updateIssue(root, row.id, { status: "done" });
    }

    // sam closes 1 slow issue (10 days old -> lower cycle efficiency), behind ann (1 fast issue)
    const slow = await issues.createIssue(root, { teamId: eng, title: "Slow fix", ...blank, assigneeId: samId });
    const slowIssue = (await issues.getIssue(root, slow.identifier)).issue;
    await (await getDb())
      .update(issuesTable)
      .set({ createdAt: new Date(Date.now() - 10 * 86_400_000) })
      .where(eq(issuesTable.id, slowIssue.id));
    await issues.updateIssue(root, slowIssue.id, { status: "done" });

    const annBoards = await getRankBoard(ann);
    expect(annBoards.map((b) => b.key)).toEqual(["ENG"]);
    expect(annBoards[0].entries.map((e) => [e.rank, e.username, e.completed])).toEqual([
      [1, "fay", 2],
      [2, "ann", 1],
      [3, "sam", 1],
    ]);
    const [fay, annEntry, sam] = annBoards[0].entries;
    expect(fay.score).toBe(fay.impactScore + fay.speedScore + fay.onTimeScore + fay.qualityScore);
    expect(fay.score).toBeGreaterThan(annEntry.score);
    expect(annEntry.score).toBeGreaterThan(sam.score);
    expect(annEntry.speedScore).toBeGreaterThan(sam.speedScore);
    expect(fay.reasons.length).toBeGreaterThan(0);
    expect(fay.summary).toContain("Leads ENG");

    // Period filtering and reopen penalty integration
    await add("pri", [eng]);
    await add("low", [eng]);
    const priId = await idOf("pri");
    const lowId = await idOf("low");
    // 1 Urgent clean issue (impact 2.0) vs 2 Low issues (impact 1.4)
    const urgent = await issues.createIssue(root, { teamId: eng, title: "Outage fix", ...blank, priority: 1, assigneeId: priId });
    await issues.updateIssue(root, (await issues.getIssue(root, urgent.identifier)).issue.id, { status: "done" });
    for (const title of ["Tiny chore 1", "Tiny chore 2"]) {
      const lowItem = await issues.createIssue(root, { teamId: eng, title, ...blank, priority: 4, assigneeId: lowId });
      await issues.updateIssue(root, (await issues.getIssue(root, lowItem.identifier)).issue.id, { status: "done" });
    }
    const afterPrio = (await getRankBoard(ann))[0].entries;
    const priRow = afterPrio.find((e) => e.username === "pri")!;
    const lowRow = afterPrio.find((e) => e.username === "low")!;
    expect(priRow.weightedImpact).toBeGreaterThan(lowRow.weightedImpact);
    expect(priRow.impactScore).toBeGreaterThan(lowRow.impactScore);

    // Reopening a Done issue drops impact & first-time-right quality
    const reopenTarget = await issues.createIssue(root, { teamId: eng, title: "Flaky fix", ...blank, priority: 2, assigneeId: priId });
    const reopenId = (await issues.getIssue(root, reopenTarget.identifier)).issue.id;
    await issues.updateIssue(root, reopenId, { status: "done" });
    await issues.updateIssue(root, reopenId, { status: "in_progress" });
    await issues.updateIssue(root, reopenId, { status: "done" });
    const afterReopen = (await getRankBoard(ann))[0].entries.find((e) => e.username === "pri")!;
    expect(afterReopen.reopened).toBe(1);
    expect(afterReopen.firstTimeRightPct).toBe(50);
    expect(afterReopen.cautions.some((c) => c.includes("reopened"))).toBe(true);

    const bobBoards = await getRankBoard(bob);
    expect(bobBoards.map((b) => b.key)).toEqual(["OPS"]);
    expect(bobBoards[0].entries.map((e) => e.username)).toEqual(["bob"]);
    expect(bobBoards[0].entries[0].score).toBe(0);
    expect(bobBoards[0].entries[0].tier).toBe("No completions");
  });

  it("assigns a default avatar on signup and validates profile image updates", async () => {
    const [annRow] = await (await getDb()).select({ avatarUrl: users.avatarUrl }).from(users).where(eq(users.id, ann.id));
    expect(DEFAULT_AVATARS).toContain(annRow.avatarUrl);

    const chosen = DEFAULT_AVATARS[3];
    await admin.updateProfile(ann, { name: "ann", email: "ann@example.com", avatarUrl: chosen });
    expect((await (await getDb()).select({ avatarUrl: users.avatarUrl }).from(users).where(eq(users.id, ann.id)))[0].avatarUrl).toBe(chosen);

    const custom = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/";
    await admin.updateProfile(ann, { name: "ann", email: "ann@example.com", avatarUrl: custom });
    expect((await (await getDb()).select({ avatarUrl: users.avatarUrl }).from(users).where(eq(users.id, ann.id)))[0].avatarUrl).toBe(custom);

    await expect(admin.updateProfile(ann, { name: "ann", email: "ann@example.com", avatarUrl: "https://evil.example/a.png" })).rejects.toThrow();
    await expect(admin.updateProfile(ann, { name: "ann", email: "ann@example.com", avatarUrl: "data:image/svg+xml;base64,PHN2Zz4=" })).rejects.toThrow();
  });

  it("assigns gender-matched random avatars on create and gender change, preserving custom uploads", async () => {
    await admin.createUser(root, { username: "maya", email: "maya@example.com", name: "Maya", role: "member", gender: "female", teamIds: [eng] }, "temporary-pass");
    await admin.createUser(root, { username: "liam", email: "liam@example.com", name: "Liam", role: "member", gender: "male", teamIds: [eng] }, "temporary-pass");

    const db = await getDb();
    const [maya] = await db.select().from(users).where(eq(users.username, "maya"));
    const [liam] = await db.select().from(users).where(eq(users.username, "liam"));
    expect(maya.gender).toBe("female");
    expect(FEMALE_AVATARS).toContain(maya.avatarUrl);
    expect(liam.gender).toBe("male");
    expect(MALE_AVATARS).toContain(liam.avatarUrl);

    const { token } = await auth.createSession({ id: maya.id, role: "member" });
    expect((await auth.findSessionUser(token))?.gender).toBe("female");

    // Changing gender on a preset avatar swaps it to the matching gender pool.
    await admin.updateUser(root, liam.id, { name: "Liam", email: "liam@example.com", role: "member", gender: "female", active: true, teamIds: [eng] });
    const [liamUpdated] = await db.select().from(users).where(eq(users.id, liam.id));
    expect(liamUpdated.gender).toBe("female");
    expect(FEMALE_AVATARS).toContain(liamUpdated.avatarUrl);

    // Custom uploaded photos are preserved when gender is changed.
    const custom = "data:image/png;base64,iVBORw0KGgo=";
    await admin.updateProfile({ id: maya.id, role: "member" }, { name: "Maya", email: "maya@example.com", avatarUrl: custom });
    await admin.updateUser(root, maya.id, { name: "Maya", email: "maya@example.com", role: "member", gender: "male", active: true, teamIds: [eng] });
    const [mayaUpdated] = await db.select().from(users).where(eq(users.id, maya.id));
    expect(mayaUpdated.gender).toBe("male");
    expect(mayaUpdated.avatarUrl).toBe(custom);
  });
});
