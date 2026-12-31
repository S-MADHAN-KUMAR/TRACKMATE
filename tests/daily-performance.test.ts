import { beforeAll, describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";
import { eq } from "drizzle-orm";

vi.mock("server-only", () => ({}));

import { getDb } from "@/db";
import { runMigrations } from "@/db/migrate";
import { teams, users } from "@/db/schema";
import { hashPassword } from "@/lib/crypto";
import { buildMonthDays, isWeekendDate } from "@/lib/daily-dates";
import {
  buildMemberPerformancePdf,
  buildMemberPerformanceWorkbook,
  buildTeamPerformancePdf,
  buildTeamPerformanceWorkbook,
} from "@/lib/performance-export";
import type { Actor } from "@/lib/services/access";
import * as admin from "@/lib/services/admin";
import * as daily from "@/lib/services/daily-updates";
import * as issues from "@/lib/services/issues";

let root: Actor, ann: Actor, bob: Actor, eng: string, ops: string;

beforeAll(async () => {
  await runMigrations();
  const db = await getDb();
  const [r] = await db
    .insert(users)
    .values({
      username: "root",
      email: "root@example.com",
      name: "Root",
      role: "admin",
      passwordHash: await hashPassword("root-password"),
    })
    .returning();
  root = r;

  await admin.saveTeam(root, null, { name: "Engineering", key: "ENG", color: "#3b6fb6", memberIds: [] });
  await admin.saveTeam(root, null, { name: "Operations", key: "OPS", color: "#d1453b", memberIds: [] });
  const allTeams = await db.select().from(teams);
  eng = allTeams.find((t) => t.key === "ENG")!.id;
  ops = allTeams.find((t) => t.key === "OPS")!.id;

  await admin.createUser(
    root,
    { username: "ann", email: "ann@example.com", name: "Ann Lee", role: "member", teamIds: [eng] },
    "temporary-pass",
  );
  await admin.createUser(
    root,
    { username: "bob", email: "bob@example.com", name: "Bob Ray", role: "member", teamIds: [ops] },
    "temporary-pass",
  );
  const allUsers = await db.select().from(users);
  ann = { id: allUsers.find((u) => u.username === "ann")!.id, role: "member" };
  bob = { id: allUsers.find((u) => u.username === "bob")!.id, role: "member" };
});

describe("daily updates and team performance", () => {
  it("defaults Saturdays and Sundays to leave and handles explicit work/leave overrides", async () => {
    // 2026-12-05 is Saturday, 2026-12-06 is Sunday, 2026-12-07 is Monday.
    expect(isWeekendDate("2026-12-05")).toBe(true);
    expect(isWeekendDate("2026-12-06")).toBe(true);
    expect(isWeekendDate("2026-12-07")).toBe(false);

    const { days } = buildMonthDays("2026-12");
    expect(days.length).toBe(31);
    expect(days.filter((d) => d.isWeekend).length).toBe(8);

    // Ann logs weekday work, explicit weekday leave, and overrides one Saturday with work.
    await daily.saveDailyUpdate(ann, {
      workDate: "2026-12-01",
      status: "work",
      content: "=Shipped auth fix",
      blockers: "Waiting on QA",
      noteColor: "mint",
    });
    await daily.saveDailyUpdate(ann, {
      workDate: "2026-12-02",
      status: "leave",
      content: "Sick leave",
      blockers: "",
      noteColor: "pink",
    });
    await daily.saveDailyUpdate(ann, {
      workDate: "2026-12-05",
      status: "work",
      content: "On-call incident support",
      blockers: "",
      noteColor: "sky",
    });

    // Upsert updates existing day cleanly.
    await daily.saveDailyUpdate(ann, {
      workDate: "2026-12-01",
      status: "work",
      content: "=Shipped auth fix + tests",
      blockers: "",
      noteColor: "yellow",
    });

    const annLogs = await daily.listMyDailyUpdates(ann, "2026-12");
    expect(annLogs.length).toBe(3);
    expect(annLogs.find((u) => u.workDate === "2026-12-01")?.content).toBe("=Shipped auth fix + tests");

    // Delete only affects caller's own entry.
    await daily.deleteDailyUpdate(bob, "2026-12-01");
    expect((await daily.listMyDailyUpdates(ann, "2026-12")).length).toBe(3);

    // Create an issue for Ann so issues sheet & score are populated.
    const created = await issues.createIssue(root, {
      teamId: eng,
      title: "Fix dashboard export",
      description: "",
      status: "todo",
      priority: 1,
      assigneeId: ann.id,
      projectId: null,
      dueDate: null,
      labelIds: [],
    });
    const iss = (await issues.getIssue(root, created.identifier)).issue;
    await issues.updateIssue(root, iss.id, { status: "done" });

    // Strict scoping: Bob sees only OPS; Root sees both ENG and OPS.
    const bobReport = await daily.getTeamPerformance(bob, "2026-12");
    expect(bobReport.teams.map((t) => t.key)).toEqual(["OPS"]);

    const rootReport = await daily.getTeamPerformance(root, "2026-12");
    expect(rootReport.teams.map((t) => t.key).sort()).toEqual(["ENG", "OPS"]);

    const engTeam = rootReport.teams.find((t) => t.key === "ENG")!;
    const annPerf = engTeam.members.find((m) => m.username === "ann")!;
    expect(annPerf.loggedWorkDays).toBe(2); // Dec 1 (weekday) + Dec 5 (Sat override)
    expect(annPerf.weekdayWorkDays).toBe(1);
    expect(annPerf.weekendWorkDays).toBe(1);
    expect(annPerf.weekdayLeaveDays).toBe(1); // Dec 2
    expect(annPerf.weekendLeaveDays).toBe(0); // Only explicit weekend leaves count
    expect(annPerf.days.find((d) => d.date === "2026-12-06")?.effectiveStatus).toBe("weekend");
    expect(annPerf.days.find((d) => d.date === "2026-12-05")?.effectiveStatus).toBe("work");
    expect(annPerf.days.find((d) => d.date === "2026-12-02")?.effectiveStatus).toBe("leave");
    expect(annPerf.issues.length).toBe(1);

    // Export All-Team Excel & verify sheets + formula neutralization
    const meta = { exportedBy: "Root", exportedAt: new Date("2026-12-31T12:00:00Z") };
    const teamXlsx = await buildTeamPerformanceWorkbook(rootReport, meta);
    expect(teamXlsx.subarray(0, 2).toString("ascii")).toBe("PK");
    const teamWb = new ExcelJS.Workbook();
    await teamWb.xlsx.load(teamXlsx as unknown as ExcelJS.Buffer);
    expect(teamWb.worksheets.map((w) => w.name)).toEqual(["Overview", "Daily Work Log", "Assigned Issues", "Methodology"]);

    // Export Individual Member Excel & verify sheets + neutralized content + no default weekend leave rows
    const memXlsx = await buildMemberPerformanceWorkbook(annPerf, "2026-12", meta);
    const memWb = new ExcelJS.Workbook();
    await memWb.xlsx.load(memXlsx as unknown as ExcelJS.Buffer);
    expect(memWb.worksheets.map((w) => w.name)).toEqual(["Member Summary", "Daily Work Log", "Assigned Issues"]);
    const memDaily = memWb.getWorksheet("Daily Work Log")!;
    expect(memDaily.getCell("D4").value).toBe("'=Shipped auth fix + tests");
    const statuses: string[] = [];
    memDaily.eachRow((row, rowNumber) => {
      if (rowNumber >= 4) statuses.push(String(row.getCell(3).value));
    });
    expect(statuses).not.toContain("Weekend (Leave)");
    expect(statuses).not.toContain("Weekend");
    expect(memWb.getWorksheet("Member Summary")!.getCell("B11").value).toBe(1); // Only explicit weekday leave

    const teamDaily = teamWb.getWorksheet("Daily Work Log")!;
    const teamStatuses: string[] = [];
    teamDaily.eachRow((row, rowNumber) => {
      if (rowNumber >= 4) teamStatuses.push(String(row.getCell(6).value));
    });
    expect(teamStatuses).not.toContain("Weekend (Leave)");
    expect(teamStatuses).not.toContain("Weekend");
    expect(teamWb.getWorksheet("Overview")!.getCell("N5").value).toBe(annPerf.weekdayLeaveDays);

    // Export All-Team PDF & Individual Member PDF
    const teamPdf = await buildTeamPerformancePdf(rootReport, meta);
    expect(teamPdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(teamPdf.length).toBeGreaterThan(2000);

    const memPdf = await buildMemberPerformancePdf(annPerf, "2026-12", meta);
    expect(memPdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(memPdf.length).toBeGreaterThan(2000);

    // Clean up Ann's Dec 1 entry -> verify deletion works
    await daily.deleteDailyUpdate(ann, "2026-12-01");
    expect((await daily.listMyDailyUpdates(ann, "2026-12")).length).toBe(2);
    // Keep TS happy with eq import used by query sanity check
    expect((await (await getDb()).select().from(users).where(eq(users.username, "ann"))).length).toBe(1);
  });
});
