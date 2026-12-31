import { describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";

vi.mock("server-only", () => ({}));

import {
  confidenceFor,
  explainRankEntry,
  recencyWeightFor,
  reopenMultiplierFor,
  speedEfficiencyFor,
  tierFor,
} from "@/lib/ranking";
import { buildRankPdf, buildRankWorkbook } from "@/lib/rank-export";
import type { TeamRankBoard } from "@/lib/services/access";

const HOUR = 3_600_000;
const DAY = 86_400_000;

const sampleBoard: TeamRankBoard[] = [
  {
    id: "team-1",
    key: "ENG",
    name: "Engineering",
    color: "#3b6fb6",
    period: "all",
    teamMaxImpact: 10,
    impactAnchor: 10,
    totalCompleted: 9,
    generatedAt: "2026-12-31T10:00:00.000Z",
    entries: [
      {
        rank: 1,
        id: "u-1",
        name: "Alice Rao",
        username: "alice",
        avatarUrl: null,
        role: "member",
        score: 933,
        tier: "Top Performer",
        confidence: "High",
        completed: 8,
        open: 2,
        urgentOrHigh: 4,
        reopened: 0,
        reopenedOpen: 0,
        withDueDate: 8,
        onTime: 7,
        weightedImpact: 10,
        firstTimeRightPct: 100,
        onTimePct: 88,
        avgCycleMs: 11 * HOUR,
        usedCycleTimeCount: 6,
        avgSpeedEffPct: 95,
        impactScore: 400,
        speedScore: 176,
        onTimeScore: 165,
        qualityScore: 192,
        reasons: ["Highest weighted impact in ENG (10.0 pts across 8 issues, 4 Urgent/High)", "Clean execution: 100% first-time-right with 0 reopened issues"],
        cautions: [],
        summary: "Leads ENG with 933/1000, driven by weighted impact (400/400), cycle efficiency (176/200), on-time delivery (165/200), first-time-right quality (192/200).",
      },
      {
        rank: 2,
        id: "u-2",
        name: "=SUM(1+1) Tester",
        username: "bob",
        avatarUrl: null,
        role: "member",
        score: 520,
        tier: "Consistent",
        confidence: "Low",
        completed: 1,
        open: 0,
        urgentOrHigh: 0,
        reopened: 0,
        reopenedOpen: 0,
        withDueDate: 0,
        onTime: 0,
        weightedImpact: 1,
        firstTimeRightPct: 100,
        onTimePct: null,
        avgCycleMs: 4 * HOUR,
        usedCycleTimeCount: 0,
        avgSpeedEffPct: 100,
        impactScore: 40,
        speedScore: 147,
        onTimeScore: 140,
        qualityScore: 173,
        reasons: ["Delivered 1 completed issue (1.0 weighted impact pts)"],
        cautions: ["Small sample size (1 issue) — Bayesian smoothing moderated speed, deadline, and quality scores."],
        summary: "Ranked #2 in ENG with 520/1000, from 1 completed issue (1.0 impact pts).",
      },
    ],
  },
];

describe("ranking math", () => {
  it("uses smooth log decay for speed efficiency vs priority targets", () => {
    expect(speedEfficiencyFor(6 * HOUR, 1)).toBe(1); // Urgent target 8h
    expect(speedEfficiencyFor(16 * HOUR, 1)).toBeLessThan(1);
    expect(speedEfficiencyFor(16 * HOUR, 1)).toBeGreaterThan(0.65);
    expect(speedEfficiencyFor(1000 * HOUR, 3)).toBeGreaterThanOrEqual(0.15);
  });

  it("applies bounded recency decay and reopen penalty", () => {
    const now = new Date("2026-12-31T00:00:00Z");
    expect(recencyWeightFor(now, now)).toBeCloseTo(1, 5);
    expect(recencyWeightFor(new Date(now.getTime() - 90 * DAY), now)).toBeCloseTo(0.8, 2);
    expect(recencyWeightFor(new Date(now.getTime() - 3650 * DAY), now)).toBeGreaterThanOrEqual(0.6);

    expect(reopenMultiplierFor(0)).toBe(1);
    expect(reopenMultiplierFor(1)).toBe(0.75);
    expect(reopenMultiplierFor(5)).toBe(0.55);
  });

  it("assigns performance tiers, confidence levels, and zero-completion explanations", () => {
    expect(tierFor(0, 0)).toBe("No completions");
    expect(tierFor(850, 6)).toBe("Top Performer");
    expect(tierFor(700, 4)).toBe("High Performer");
    expect(tierFor(500, 2)).toBe("Consistent");
    expect(tierFor(300, 1)).toBe("Building");

    expect(confidenceFor(0)).toBe("None");
    expect(confidenceFor(1)).toBe("Low");
    expect(confidenceFor(3)).toBe("Medium");
    expect(confidenceFor(8)).toBe("High");

    const zero = explainRankEntry({
      rank: 3,
      teamKey: "ENG",
      teamMaxImpact: 10,
      completed: 0,
      urgentOrHigh: 0,
      reopened: 0,
      reopenedOpen: 0,
      withDueDate: 0,
      onTime: 0,
      weightedImpact: 0,
      firstTimeRightPct: null,
      onTimePct: null,
      avgCycleMs: null,
      usedCycleTimeCount: 0,
      avgSpeedEffPct: null,
      impactScore: 0,
      speedScore: 0,
      onTimeScore: 0,
      qualityScore: 0,
      score: 0,
    });
    expect(zero.reasons).toEqual([]);
    expect(zero.summary).toContain("score is 0");
  });
});

describe("rank board exports", () => {
  it("builds a styled multi-sheet Excel workbook with formula neutralization", async () => {
    const buf = await buildRankWorkbook(sampleBoard, {
      period: "all",
      exportedBy: "Root Admin",
      exportedAt: new Date("2026-12-31T10:00:00Z"),
    });
    expect(buf.length).toBeGreaterThan(2000);
    expect(buf.subarray(0, 2).toString("ascii")).toBe("PK");

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Top Performers", "Team Summary", "Methodology"]);

    const topSheet = wb.getWorksheet("Top Performers")!;
    expect(topSheet.getCell("D5").value).toBe("Alice Rao");
    expect(topSheet.getCell("I5").value).toBe(933);
    expect(String(topSheet.getCell("U5").value)).toContain("Leads ENG");
    // Formula injection neutralized with leading apostrophe
    expect(topSheet.getCell("D6").value).toBe("'=SUM(1+1) Tester");
  });

  it("builds a valid PDF report buffer", async () => {
    const buf = await buildRankPdf(sampleBoard, {
      period: "all",
      exportedBy: "Root Admin",
      exportedAt: new Date("2026-12-31T10:00:00Z"),
    });
    expect(buf.length).toBeGreaterThan(1500);
    expect(buf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });
});
