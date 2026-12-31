import "server-only";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { PRIORITY_LABEL, STATUS_LABEL, type Status } from "./constants";
import { dayStatusLabel, monthLabel, type DayStatus } from "./daily-dates";
import { formatDurationMs, RANK_METHODOLOGY_ROWS } from "./ranking";
import type { MemberPerformance, TeamPerformanceReport } from "./services/daily-updates";

type ExportMeta = {
  exportedBy: string;
  exportedAt: Date;
};

function safeCell(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) return `'${value}`;
  return value;
}

function pdfSafe(value: string): string {
  return value
    .replaceAll("≤", "<=")
    .replaceAll("≥", ">=")
    .replaceAll("→", "->")
    .replaceAll("×", "x")
    .replaceAll("–", "-")
    .replaceAll("—", "-")
    .replaceAll("“", '"')
    .replaceAll("”", '"')
    .replaceAll("’", "'")
    .replaceAll("·", "|")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
}

function formatTs(date: Date): string {
  return date.toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

function statusExcelArgb(status: DayStatus): string {
  switch (status) {
    case "work":
      return "FFDCFCE7"; // emerald-100
    case "leave":
      return "FFFEF3C7"; // amber-100
    case "weekend":
      return "FFF4F4F5"; // zinc-100
    case "missed":
      return "FFFFE4E6"; // rose-100
    case "upcoming":
      return "FFFFFFFF";
  }
}

function statusPdfColor(status: DayStatus): { bg: string; fg: string } {
  switch (status) {
    case "work":
      return { bg: "#DCFCE7", fg: "#166534" };
    case "leave":
      return { bg: "#FEF3C7", fg: "#92400E" };
    case "weekend":
      return { bg: "#F4F4F5", fg: "#71717A" };
    case "missed":
      return { bg: "#FFE4E6", fg: "#BE123C" };
    case "upcoming":
      return { bg: "#F4F4F5", fg: "#52525B" };
  }
}

function headerBar(ws: ExcelJS.Worksheet, range: string, title: string, subtitle?: string, subRange?: string) {
  ws.mergeCells(range);
  const c = ws.getCell(range.split(":")[0]);
  c.value = safeCell(title);
  c.font = { size: 15, bold: true, color: { argb: "FFFFFFFF" } };
  c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF18181B" } };
  c.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.getRow(Number(range.split(":")[0].replace(/\D/g, ""))).height = 29;

  if (subtitle && subRange) {
    ws.mergeCells(subRange);
    const sc = ws.getCell(subRange.split(":")[0]);
    sc.value = safeCell(subtitle);
    sc.font = { size: 9.5, italic: true, color: { argb: "FF52525B" } };
    sc.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F4F5" } };
    sc.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    ws.getRow(Number(subRange.split(":")[0].replace(/\D/g, ""))).height = 19;
  }
}

function styleTableHead(row: ExcelJS.Row, ws: ExcelJS.Worksheet, cols: Array<{ header: string; width: number; align?: ExcelJS.Alignment["horizontal"] }>) {
  cols.forEach((col, i) => {
    const cell = row.getCell(i + 1);
    cell.value = col.header;
    cell.font = { bold: true, size: 9.5, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF27272A" } };
    cell.alignment = { vertical: "middle", horizontal: col.align ?? "left", wrapText: true };
    cell.border = {
      bottom: { style: "medium", color: { argb: "FFF59E0B" } },
      right: { style: "thin", color: { argb: "FF3F3F46" } },
    };
    ws.getColumn(i + 1).width = col.width;
  });
  row.height = 25;
}

/** Builds a comprehensive Excel workbook covering all teams' progress, daily updates, issues, and methodology. */
export async function buildTeamPerformanceWorkbook(report: TeamPerformanceReport, meta: ExportMeta): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Trackmate";
  wb.created = meta.exportedAt;
  wb.modified = meta.exportedAt;

  const mLabel = monthLabel(report.month);
  const tsLabel = formatTs(meta.exportedAt);
  const allMembers = report.teams.flatMap((t) => t.members);

  // Sheet 1: Overview
  const ov = wb.addWorksheet("Overview", { views: [{ state: "frozen", ySplit: 4 }] });
  headerBar(
    ov,
    "A1:Q1",
    `Trackmate - Team Performance Report (${mLabel})`,
    `Generated: ${tsLabel}  |  Exported by: ${meta.exportedBy}  |  Teams: ${report.teams.length}  |  Members: ${allMembers.length}  |  Working Days: ${report.workingDays} (weekends excluded from leave counts)`,
    "A2:Q2",
  );
  ov.getRow(3).height = 8;

  const ovCols: Array<{ header: string; width: number; align?: ExcelJS.Alignment["horizontal"] }> = [
    { header: "Team", width: 18 },
    { header: "Rank", width: 7, align: "center" },
    { header: "Member", width: 22 },
    { header: "Username", width: 15 },
    { header: "Tier", width: 15, align: "center" },
    { header: "Score (/1000)", width: 13, align: "right" },
    { header: "Impact (/400)", width: 12, align: "right" },
    { header: "Speed (/200)", width: 11, align: "right" },
    { header: "On-Time (/200)", width: 13, align: "right" },
    { header: "Quality (/200)", width: 12, align: "right" },
    { header: "Issues Done", width: 11, align: "right" },
    { header: "Open Issues", width: 11, align: "right" },
    { header: "Work Logged", width: 12, align: "right" },
    { header: "Leave Days", width: 11, align: "right" },
    { header: "Missed Days", width: 11, align: "right" },
    { header: "Update Rate", width: 12, align: "right" },
    { header: "Why They Perform / Notes", width: 56 },
  ];
  styleTableHead(ov.getRow(4), ov, ovCols);

  let rowIdx = 5;
  for (const m of allMembers) {
    const r = ov.getRow(rowIdx);
    const why = [m.rank.summary, ...m.rank.reasons, ...m.rank.cautions].filter(Boolean).join(" | ");
    const vals = [
      safeCell(`${m.teamName} (${m.teamKey})`),
      m.rank.rank,
      safeCell(m.name),
      safeCell(`@${m.username}`),
      m.rank.tier,
      m.rank.score,
      m.rank.impactScore,
      m.rank.speedScore,
      m.rank.onTimeScore,
      m.rank.qualityScore,
      m.rank.completed,
      m.issuesOpen,
      m.loggedWorkDays,
      m.weekdayLeaveDays,
      m.missedDays,
      m.updateRatePct === null ? "—" : m.updateRatePct / 100,
      safeCell(why),
    ];
    vals.forEach((v, cIdx) => {
      const cell = r.getCell(cIdx + 1);
      cell.value = v;
      cell.font = {
        size: 9.5,
        bold: cIdx === 1 || cIdx === 5,
        color: { argb: cIdx === 14 && m.missedDays > 0 ? "FFBE123C" : "FF18181B" },
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: {
          argb:
            m.rank.completed > 0 && m.rank.rank === 1
              ? "FFFEF3C7"
              : rowIdx % 2 === 0
                ? "FFFAFAFA"
                : "FFFFFFFF",
        },
      };
      cell.alignment = { vertical: "top", horizontal: ovCols[cIdx].align ?? "left", wrapText: cIdx === 16 };
      if (cIdx === 15 && typeof v === "number") cell.numFmt = "0%";
      cell.border = { bottom: { style: "thin", color: { argb: "FFE4E4E7" } } };
    });
    r.height = Math.max(24, Math.min(84, Math.ceil(why.length / 60) * 14 + 10));
    rowIdx += 1;
  }
  ov.autoFilter = { from: { row: 4, column: 1 }, to: { row: Math.max(4, rowIdx - 1), column: ovCols.length } };

  // Sheet 2: Daily Work Log
  const dl = wb.addWorksheet("Daily Work Log", { views: [{ state: "frozen", ySplit: 3 }] });
  headerBar(
    dl,
    "A1:H1",
    `Daily Work Log - ${mLabel} (weekends excluded unless logged)`,
    `Generated: ${tsLabel}`,
    "A2:H2",
  );
  const dlCols: Array<{ header: string; width: number; align?: ExcelJS.Alignment["horizontal"] }> = [
    { header: "Date", width: 13 },
    { header: "Day", width: 9, align: "center" },
    { header: "Team", width: 16 },
    { header: "Member", width: 22 },
    { header: "Username", width: 15 },
    { header: "Status", width: 17, align: "center" },
    { header: "Daily Work Update / Leave Note", width: 60 },
    { header: "Blockers / Next Steps", width: 34 },
  ];
  styleTableHead(dl.getRow(3), dl, dlCols);

  let dRow = 4;
  for (const m of allMembers) {
    for (const d of m.days) {
      if (d.effectiveStatus === "upcoming" || d.effectiveStatus === "weekend") continue;
      const r = dl.getRow(dRow);
      const body =
        d.content ||
        (d.effectiveStatus === "missed"
          ? "No daily update submitted"
          : "—");
      const vals = [
        d.date,
        d.weekdayShort,
        safeCell(`${m.teamName} (${m.teamKey})`),
        safeCell(m.name),
        safeCell(`@${m.username}`),
        dayStatusLabel(d.effectiveStatus),
        safeCell(body),
        safeCell(d.blockers || ""),
      ];
      vals.forEach((v, cIdx) => {
        const cell = r.getCell(cIdx + 1);
        cell.value = v;
        cell.font = { size: 9, bold: cIdx === 5, color: { argb: cIdx === 5 && d.effectiveStatus === "missed" ? "FFBE123C" : "FF18181B" } };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: cIdx === 5 ? statusExcelArgb(d.effectiveStatus) : dRow % 2 === 0 ? "FFFAFAFA" : "FFFFFFFF" },
        };
        cell.alignment = { vertical: "top", horizontal: dlCols[cIdx].align ?? "left", wrapText: cIdx >= 6 };
        cell.border = { bottom: { style: "thin", color: { argb: "FFE4E4E7" } } };
      });
      r.height = Math.max(19, Math.min(90, Math.ceil(Math.max(body.length, d.blockers.length * 1.4) / 62) * 13 + 8));
      dRow += 1;
    }
  }
  dl.autoFilter = { from: { row: 3, column: 1 }, to: { row: Math.max(3, dRow - 1), column: dlCols.length } };

  // Sheet 3: Assigned Issues
  const isSheet = wb.addWorksheet("Assigned Issues", { views: [{ state: "frozen", ySplit: 2 }] });
  headerBar(isSheet, "A1:G1", `Assigned Issues Snapshot - ${mLabel}`);
  const isCols: Array<{ header: string; width: number }> = [
    { header: "Key", width: 12 },
    { header: "Team", width: 18 },
    { header: "Member", width: 22 },
    { header: "Title", width: 48 },
    { header: "Status", width: 14 },
    { header: "Priority", width: 13 },
    { header: "Due Date", width: 13 },
  ];
  styleTableHead(isSheet.getRow(2), isSheet, isCols);

  let iRow = 3;
  for (const m of allMembers) {
    for (const iss of m.issues) {
      const r = isSheet.getRow(iRow);
      const vals = [
        iss.identifier,
        safeCell(m.teamName),
        safeCell(m.name),
        safeCell(iss.title),
        STATUS_LABEL[iss.status as Status] ?? iss.status,
        PRIORITY_LABEL[iss.priority] ?? "—",
        iss.dueDate ?? "—",
      ];
      vals.forEach((v, cIdx) => {
        const cell = r.getCell(cIdx + 1);
        cell.value = v;
        cell.font = { size: 9, bold: cIdx === 0, color: { argb: "FF18181B" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: iRow % 2 === 0 ? "FFFAFAFA" : "FFFFFFFF" } };
        cell.alignment = { vertical: "top", wrapText: cIdx === 3 };
        cell.border = { bottom: { style: "thin", color: { argb: "FFE4E4E7" } } };
      });
      iRow += 1;
    }
  }
  isSheet.autoFilter = { from: { row: 2, column: 1 }, to: { row: Math.max(2, iRow - 1), column: isCols.length } };

  // Sheet 4: Methodology
  const ms = wb.addWorksheet("Methodology", { views: [{ state: "frozen", ySplit: 2 }] });
  headerBar(ms, "A1:D1", "Scoring Methodology, Attendance & Leave Rules");
  styleTableHead(ms.getRow(2), ms, [
    { header: "Factor", width: 24 },
    { header: "Weight / Rule", width: 18 },
    { header: "Formula / Definition", width: 58 },
    { header: "Purpose", width: 46 },
  ]);
  const rows = [
    ...RANK_METHODOLOGY_ROWS,
    {
      factor: "Weekends & Leave Counts",
      weight: "Attendance",
      rule: "Saturdays and Sundays are non-working days and are excluded from leave counts and exported logs unless a member explicitly logs work or leave on that day.",
      purpose: "Keeps leave totals accurate to actual weekday/explicit leave taken.",
    },
    {
      factor: "Daily Update Compliance",
      weight: "Percentage",
      rule: "Weekday work logs / (Elapsed Mon-Fri days - Explicit weekday leave days).",
      purpose: "Tracks daily reporting consistency without penalizing approved PTO or weekends.",
    },
  ];
  rows.forEach((item, idx) => {
    const r = ms.getRow(idx + 3);
    [item.factor, item.weight, item.rule, item.purpose].forEach((v, cIdx) => {
      const cell = r.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { size: 9, bold: cIdx === 0, color: { argb: "FF18181B" } };
      cell.alignment = { vertical: "top", wrapText: true };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: idx % 2 === 0 ? "FFFFFFFF" : "FFFAFAFA" } };
      cell.border = { bottom: { style: "thin", color: { argb: "FFE4E4E7" } } };
    });
    r.height = 42;
  });

  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Builds a detailed Excel report for one individual team member. */
export async function buildMemberPerformanceWorkbook(
  member: MemberPerformance,
  month: string,
  meta: ExportMeta,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Trackmate";
  wb.created = meta.exportedAt;
  wb.modified = meta.exportedAt;

  const mLabel = monthLabel(month);
  const tsLabel = formatTs(meta.exportedAt);

  // Sheet 1: Summary
  const ws = wb.addWorksheet("Member Summary");
  headerBar(
    ws,
    "A1:D1",
    `${member.name} (@${member.username}) - Performance Report`,
    `Team: ${member.teamName} (${member.teamKey})  |  Period: ${mLabel}  |  Generated: ${tsLabel}  |  Exported by: ${meta.exportedBy}`,
    "A2:D2",
  );
  ws.getColumn(1).width = 26;
  ws.getColumn(2).width = 20;
  ws.getColumn(3).width = 26;
  ws.getColumn(4).width = 24;

  const kv: Array<[string, string | number, string, string | number]> = [
    ["Team Rank", `#${member.rank.rank}`, "Performance Score", `${member.rank.score} / 1000`],
    ["Performance Tier", member.rank.tier, "Confidence Level", member.rank.confidence],
    ["Weighted Impact", `${member.rank.impactScore} / 400`, "Cycle Speed", `${member.rank.speedScore} / 200`],
    ["On-Time Reliability", `${member.rank.onTimeScore} / 200`, "First-Time-Right", `${member.rank.qualityScore} / 200`],
    ["Issues Completed (Total)", member.rank.completed, "Open Issues", member.issuesOpen],
    ["Avg Cycle Time", formatDurationMs(member.rank.avgCycleMs), "Reopened Issues", member.rank.reopened + member.rank.reopenedOpen],
    ["Work Days Logged", member.loggedWorkDays, "Update Compliance", member.updateRatePct === null ? "—" : `${member.updateRatePct}%`],
    ["Leave Days", member.weekdayLeaveDays, "Weekend Work Days", member.weekendWorkDays],
    ["Missed Weekdays", member.missedDays, "Current Streak", `${member.streak} days`],
  ];
  kv.forEach((pair, idx) => {
    const r = ws.getRow(idx + 4);
    pair.forEach((v, cIdx) => {
      const cell = r.getCell(cIdx + 1);
      cell.value = typeof v === "string" ? safeCell(v) : v;
      cell.font = { size: 10, bold: cIdx % 2 === 1, color: { argb: cIdx % 2 === 0 ? "FF52525B" : "FF18181B" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: cIdx % 2 === 0 ? "FFF4F4F5" : "FFFFFFFF" } };
      cell.border = { bottom: { style: "thin", color: { argb: "FFE4E4E7" } } };
    });
    r.height = 22;
  });

  ws.mergeCells("A15:D15");
  const wHead = ws.getCell("A15");
  wHead.value = "Why They Rank Here & Highlights";
  wHead.font = { bold: true, size: 11, color: { argb: "FFFFFFFF" } };
  wHead.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF27272A" } };
  wHead.alignment = { vertical: "middle", indent: 1 };
  ws.getRow(15).height = 24;

  const lines = [
    member.rank.summary,
    ...member.rank.reasons.map((r) => `+ ${r}`),
    ...member.rank.cautions.map((c) => `! ${c}`),
  ];
  lines.forEach((line, idx) => {
    const rowNo = 16 + idx;
    ws.mergeCells(`A${rowNo}:D${rowNo}`);
    const c = ws.getCell(`A${rowNo}`);
    c.value = safeCell(line);
    c.font = { size: 9.5, color: { argb: line.startsWith("!") ? "FF92400E" : "FF18181B" } };
    c.alignment = { wrapText: true, vertical: "middle" };
    c.border = { bottom: { style: "thin", color: { argb: "FFE4E4E7" } } };
    ws.getRow(rowNo).height = Math.max(20, Math.ceil(line.length / 95) * 14 + 8);
  });

  // Sheet 2: Full Month Daily Log
  const dl = wb.addWorksheet("Daily Work Log", { views: [{ state: "frozen", ySplit: 3 }] });
  headerBar(dl, "A1:E1", `${member.name} - Daily Work Updates (${mLabel})`, "Weekends excluded unless work or explicit leave is logged.", "A2:E2");
  styleTableHead(dl.getRow(3), dl, [
    { header: "Date", width: 13 },
    { header: "Day", width: 11 },
    { header: "Status", width: 18, align: "center" },
    { header: "Daily Work Update / Leave Note", width: 64 },
    { header: "Blockers / Next Steps", width: 36 },
  ]);

  member.days.filter((d) => d.effectiveStatus !== "weekend").forEach((d, idx) => {
    const r = dl.getRow(idx + 4);
    const body =
      d.content ||
      (d.effectiveStatus === "missed"
        ? "No update submitted"
        : d.effectiveStatus === "upcoming"
          ? "Upcoming working day"
          : "—");
    [d.date, d.weekdayLong, dayStatusLabel(d.effectiveStatus), safeCell(body), safeCell(d.blockers || "")].forEach((v, cIdx) => {
      const cell = r.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { size: 9.5, bold: cIdx === 2, color: { argb: "FF18181B" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: cIdx === 2 ? statusExcelArgb(d.effectiveStatus) : idx % 2 === 0 ? "FFFFFFFF" : "FFFAFAFA" },
      };
      cell.alignment = { vertical: "top", horizontal: cIdx === 2 ? "center" : "left", wrapText: cIdx >= 3 };
      cell.border = { bottom: { style: "thin", color: { argb: "FFE4E4E7" } } };
    });
    r.height = Math.max(20, Math.min(90, Math.ceil(Math.max(body.length, d.blockers.length * 1.4) / 66) * 14 + 8));
  });

  // Sheet 3: Assigned Issues
  const isSheet = wb.addWorksheet("Assigned Issues", { views: [{ state: "frozen", ySplit: 2 }] });
  headerBar(isSheet, "A1:E1", `${member.name} - Assigned Issues (${member.teamKey})`);
  styleTableHead(isSheet.getRow(2), isSheet, [
    { header: "Key", width: 13 },
    { header: "Title", width: 52 },
    { header: "Status", width: 15 },
    { header: "Priority", width: 13 },
    { header: "Due Date", width: 14 },
  ]);
  member.issues.forEach((iss, idx) => {
    const r = isSheet.getRow(idx + 3);
    [
      iss.identifier,
      safeCell(iss.title),
      STATUS_LABEL[iss.status as Status] ?? iss.status,
      PRIORITY_LABEL[iss.priority] ?? "—",
      iss.dueDate ?? "—",
    ].forEach((v, cIdx) => {
      const cell = r.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { size: 9.5, bold: cIdx === 0, color: { argb: "FF18181B" } };
      cell.alignment = { vertical: "top", wrapText: cIdx === 1 };
      cell.border = { bottom: { style: "thin", color: { argb: "FFE4E4E7" } } };
    });
    r.height = 22;
  });

  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Builds an executive A4 landscape PDF covering all teams and their members' daily work logs. */
export async function buildTeamPerformancePdf(report: TeamPerformanceReport, meta: ExportMeta): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    layout: "landscape",
    margin: 34,
    bufferPages: true,
    info: { Title: `Trackmate Team Performance (${monthLabel(report.month)})`, Author: meta.exportedBy, Creator: "Trackmate" },
  });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((res, rej) => {
    doc.on("end", () => res(Buffer.concat(chunks)));
    doc.on("error", rej);
  });

  const m = 34;
  const pageW = doc.page.width;
  const pageH = doc.page.height;
  const contentW = pageW - m * 2;
  const bottomLimit = pageH - 38;
  const mLabel = monthLabel(report.month);
  const tsLabel = formatTs(meta.exportedAt);
  const allMembers = report.teams.flatMap((t) => t.members);

  const ensureSpace = (needed: number) => {
    if (doc.y + needed > bottomLimit) doc.addPage();
  };

  // Banner
  doc.rect(m, m, contentW, 56).fill("#18181B");
  doc.rect(m, m + 53, contentW, 3).fill("#F59E0B");
  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(18).text(pdfSafe(`Trackmate - Team Performance Report (${mLabel})`), m + 16, m + 12);
  doc
    .fillColor("#D4D4D8")
    .font("Helvetica")
    .fontSize(9)
    .text(pdfSafe(`Generated: ${tsLabel}   |   Exported by: ${meta.exportedBy}   |   Weekends excluded from leave counts`), m + 16, m + 36);
  doc.y = m + 68;

  // KPI strip
  const totalDone = report.teams.reduce((s, t) => s + t.totalCompleted, 0);
  const totalLogs = report.teams.reduce((s, t) => s + t.totalLoggedWork, 0);
  const totalMissed = report.teams.reduce((s, t) => s + t.totalMissedDays, 0);
  const kpis = [
    { l: "TEAMS", v: String(report.teams.length) },
    { l: "MEMBERS", v: String(allMembers.length) },
    { l: "COMPLETED ISSUES", v: String(totalDone) },
    { l: "WORK DAYS LOGGED", v: String(totalLogs) },
    { l: "MISSED WEEKDAYS", v: String(totalMissed) },
  ];
  const kw = (contentW - 40) / 5;
  const ky = doc.y;
  kpis.forEach((k, i) => {
    const x = m + i * (kw + 10);
    doc.roundedRect(x, ky, kw, 40, 5).fillAndStroke("#F8FAFC", "#E4E4E7");
    doc.fillColor("#71717A").font("Helvetica").fontSize(7).text(k.l, x + 8, ky + 7);
    doc.fillColor("#18181B").font("Helvetica-Bold").fontSize(14).text(k.v, x + 8, ky + 19);
  });
  doc.y = ky + 52;

  for (const team of report.teams) {
    ensureSpace(110);
    const ty = doc.y;
    doc.rect(m, ty, contentW, 22).fill("#F4F4F5");
    doc.rect(m, ty, 4, 22).fill(team.color || "#3B82F6");
    doc.fillColor("#18181B").font("Helvetica-Bold").fontSize(11.5).text(pdfSafe(`${team.name} (${team.key})`), m + 12, ty + 5.5);
    doc
      .fillColor("#52525B")
      .font("Helvetica")
      .fontSize(8)
      .text(
        pdfSafe(`${team.members.length} members | ${team.totalCompleted} done | ${team.totalLoggedWork} work logs | Avg score ${team.avgScore}/1000`),
        m + 200,
        ty + 7,
        { width: contentW - 210, align: "right" },
      );
    doc.y = ty + 28;

    const cols = [
      { l: "#", w: 28, a: "center" as const },
      { l: "Member", w: 128, a: "left" as const },
      { l: "Score", w: 48, a: "right" as const },
      { l: "Done", w: 38, a: "right" as const },
      { l: "Logs", w: 38, a: "right" as const },
      { l: "Leave", w: 40, a: "right" as const },
      { l: "Missed", w: 42, a: "right" as const },
      { l: "Rate", w: 42, a: "right" as const },
      { l: "Why They Rank Here & Progress", w: contentW - 404, a: "left" as const },
    ];
    const drawHead = () => {
      ensureSpace(24);
      const hy = doc.y;
      doc.rect(m, hy, contentW, 17).fill("#27272A");
      let cx = m;
      cols.forEach((c) => {
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(7.4).text(c.l, cx + 4, hy + 5, { width: c.w - 8, align: c.a });
        cx += c.w;
      });
      doc.y = hy + 17;
    };
    drawHead();

    team.members.forEach((mem, idx) => {
      const note = pdfSafe(mem.rank.summary);
      doc.font("Helvetica").fontSize(7.2);
      const h = Math.max(20, Math.min(48, doc.heightOfString(note, { width: cols[8].w - 8 }) + 9));
      if (doc.y + h > bottomLimit) {
        doc.addPage();
        drawHead();
      }
      const ry = doc.y;
      doc.rect(m, ry, contentW, h).fill(idx % 2 === 1 ? "#FAFAFA" : "#FFFFFF");
      doc.moveTo(m, ry + h).lineTo(m + contentW, ry + h).lineWidth(0.5).strokeColor("#E4E4E7").stroke();
      const cells = [
        `#${mem.rank.rank}`,
        pdfSafe(`${mem.name} (@${mem.username})`),
        String(mem.rank.score),
        String(mem.rank.completed),
        `${mem.loggedWorkDays}d`,
        `${mem.weekdayLeaveDays}d`,
        `${mem.missedDays}d`,
        mem.updateRatePct === null ? "-" : `${mem.updateRatePct}%`,
        note,
      ];
      let cx = m;
      cells.forEach((v, cIdx) => {
        doc
          .fillColor(cIdx === 6 && mem.missedDays > 0 ? "#BE123C" : "#18181B")
          .font(cIdx === 0 || cIdx === 2 ? "Helvetica-Bold" : "Helvetica")
          .fontSize(cIdx === 8 ? 7 : 7.5)
          .text(v, cx + 4, ry + 5, { width: cols[cIdx].w - 8, height: h - 7, align: cols[cIdx].a, ellipsis: true });
        cx += cols[cIdx].w;
      });
      doc.y = ry + h;
    });

    // Member daily work highlights below table
    for (const mem of team.members) {
      const workLogs = mem.days.filter((d) => d.effectiveStatus === "work" || d.effectiveStatus === "leave");
      if (!workLogs.length) continue;
      ensureSpace(44);
      doc.y += 8;
      doc.fillColor("#18181B").font("Helvetica-Bold").fontSize(8.5).text(pdfSafe(`${mem.name} - Logged Updates & Leaves (${mLabel})`), m + 4, doc.y);
      doc.y += 4;
      for (const d of workLogs) {
        const text = pdfSafe(`${d.date} (${d.weekdayShort}) [${dayStatusLabel(d.effectiveStatus)}] - ${d.content || "Leave"}${d.blockers ? ` | Blockers: ${d.blockers}` : ""}`);
        doc.font("Helvetica").fontSize(7.2);
        const h = Math.max(13, doc.heightOfString(text, { width: contentW - 14 }) + 3);
        if (doc.y + h > bottomLimit) doc.addPage();
        const st = statusPdfColor(d.effectiveStatus);
        doc.rect(m + 4, doc.y, 3, h - 2).fill(st.fg);
        doc.fillColor("#3F3F46").text(text, m + 12, doc.y, { width: contentW - 14 });
        doc.y += 2;
      }
    }
    doc.y += 14;
  }

  // Page numbers
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc
      .fillColor("#71717A")
      .font("Helvetica")
      .fontSize(7.5)
      .text(pdfSafe(`Trackmate Team Performance  |  ${mLabel}  |  Page ${i + 1} of ${range.count}`), m, pageH - 22, { width: contentW, align: "center" });
  }
  doc.end();
  return done;
}

/** Builds an executive A4 landscape PDF report for a single team member. */
export async function buildMemberPerformancePdf(
  member: MemberPerformance,
  month: string,
  meta: ExportMeta,
): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    layout: "landscape",
    margin: 34,
    bufferPages: true,
    info: { Title: `${member.name} - Performance Report (${monthLabel(month)})`, Author: meta.exportedBy, Creator: "Trackmate" },
  });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((res, rej) => {
    doc.on("end", () => res(Buffer.concat(chunks)));
    doc.on("error", rej);
  });

  const m = 34;
  const pageW = doc.page.width;
  const pageH = doc.page.height;
  const contentW = pageW - m * 2;
  const bottomLimit = pageH - 38;
  const mLabel = monthLabel(month);
  const ensureSpace = (n: number) => {
    if (doc.y + n > bottomLimit) doc.addPage();
  };

  // Header
  doc.rect(m, m, contentW, 58).fill("#18181B");
  doc.rect(m, m + 55, contentW, 3).fill("#F59E0B");
  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(17).text(pdfSafe(`${member.name} (@${member.username})`), m + 16, m + 11);
  doc
    .fillColor("#D4D4D8")
    .font("Helvetica")
    .fontSize(9)
    .text(pdfSafe(`Team: ${member.teamName} (${member.teamKey})   |   Period: ${mLabel}   |   Rank #${member.rank.rank} (${member.rank.tier})   |   Exported: ${formatTs(meta.exportedAt)}`), m + 16, m + 36);
  doc.y = m + 70;

  // KPI strip
  const kpis = [
    { l: "SCORE", v: `${member.rank.score} / 1000` },
    { l: "ISSUES DONE", v: `${member.rank.completed}` },
    { l: "WORK LOGGED", v: `${member.loggedWorkDays}d` },
    { l: "LEAVE DAYS", v: `${member.weekdayLeaveDays}d` },
    { l: "MISSED", v: `${member.missedDays}d` },
    { l: "COMPLIANCE", v: member.updateRatePct === null ? "-" : `${member.updateRatePct}%` },
  ];
  const kw = (contentW - 50) / 6;
  const ky = doc.y;
  kpis.forEach((k, i) => {
    const x = m + i * (kw + 10);
    doc.roundedRect(x, ky, kw, 40, 5).fillAndStroke("#F8FAFC", "#E4E4E7");
    doc.fillColor("#71717A").font("Helvetica").fontSize(7).text(k.l, x + 8, ky + 7);
    doc.fillColor("#18181B").font("Helvetica-Bold").fontSize(13).text(k.v, x + 8, ky + 19);
  });
  doc.y = ky + 50;

  // 4-pillar bars + Why box
  const boxY = doc.y;
  doc.roundedRect(m, boxY, 260, 74, 6).fillAndStroke("#FFFFFF", "#E4E4E7");
  const pillars = [
    { l: "Weighted Impact", v: member.rank.impactScore, max: 400 },
    { l: "Cycle Speed", v: member.rank.speedScore, max: 200 },
    { l: "On-Time Reliability", v: member.rank.onTimeScore, max: 200 },
    { l: "First-Time-Right", v: member.rank.qualityScore, max: 200 },
  ];
  pillars.forEach((p, idx) => {
    const py = boxY + 9 + idx * 16;
    doc.fillColor("#52525B").font("Helvetica").fontSize(7.2).text(p.l, m + 10, py, { width: 92 });
    doc.roundedRect(m + 102, py + 1.5, 110, 6, 3).fill("#E4E4E7");
    const fw = Math.round((p.v / p.max) * 110);
    if (fw > 0) doc.roundedRect(m + 102, py + 1.5, fw, 6, 3).fill("#F59E0B");
    doc.fillColor("#18181B").font("Helvetica-Bold").fontSize(7.2).text(`${p.v}/${p.max}`, m + 216, py, { width: 36, align: "right" });
  });

  const whyW = contentW - 270;
  doc.roundedRect(m + 270, boxY, whyW, 74, 6).fillAndStroke("#FFFBEB", "#FCD34D");
  doc.fillColor("#92400E").font("Helvetica-Bold").fontSize(7.5).text("WHY THEY RANK HERE", m + 280, boxY + 8);
  const whyStr = pdfSafe([member.rank.summary, ...member.rank.reasons.slice(0, 2), ...member.rank.cautions.slice(0, 1)].join(" "));
  doc.fillColor("#3F3F46").font("Helvetica").fontSize(7.6).text(whyStr, m + 280, boxY + 20, { width: whyW - 20, height: 48, ellipsis: true });
  doc.y = boxY + 86;

  // Daily Work Log Table
  doc.fillColor("#18181B").font("Helvetica-Bold").fontSize(10).text(pdfSafe(`Daily Work Updates & Leave Calendar - ${mLabel}`), m, doc.y);
  doc.y += 5;

  const dCols = [
    { l: "Date", w: 66 },
    { l: "Day", w: 58 },
    { l: "Status", w: 94 },
    { l: "Work Update / Leave Note", w: contentW - 358 },
    { l: "Blockers / Next Steps", w: 140 },
  ];
  const drawDHead = () => {
    ensureSpace(22);
    const hy = doc.y;
    doc.rect(m, hy, contentW, 17).fill("#27272A");
    let cx = m;
    dCols.forEach((c) => {
      doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(7.5).text(c.l, cx + 4, hy + 5, { width: c.w - 8 });
      cx += c.w;
    });
    doc.y = hy + 17;
  };
  drawDHead();

  member.days.filter((d) => d.effectiveStatus !== "weekend").forEach((d, idx) => {
    const body = pdfSafe(
      d.content ||
        (d.effectiveStatus === "missed"
          ? "No update submitted"
          : d.effectiveStatus === "upcoming"
            ? "Upcoming"
            : "-"),
    );
    const blk = pdfSafe(d.blockers || "");
    doc.font("Helvetica").fontSize(7.2);
    const h = Math.max(16, Math.min(54, Math.max(doc.heightOfString(body, { width: dCols[3].w - 8 }), doc.heightOfString(blk, { width: dCols[4].w - 8 })) + 7));
    if (doc.y + h > bottomLimit) {
      doc.addPage();
      drawDHead();
    }
    const ry = doc.y;
    doc.rect(m, ry, contentW, h).fill(idx % 2 === 1 ? "#FAFAFA" : "#FFFFFF");
    doc.moveTo(m, ry + h).lineTo(m + contentW, ry + h).lineWidth(0.5).strokeColor("#E4E4E7").stroke();
    const st = statusPdfColor(d.effectiveStatus);
    doc.roundedRect(m + dCols[0].w + dCols[1].w + 4, ry + 3, dCols[2].w - 10, 11, 3).fill(st.bg);

    doc.fillColor("#3F3F46").font("Helvetica").fontSize(7.2).text(d.date, m + 4, ry + 4.5, { width: dCols[0].w - 8 });
    doc.text(d.weekdayLong, m + dCols[0].w + 4, ry + 4.5, { width: dCols[1].w - 8 });
    doc.fillColor(st.fg).font("Helvetica-Bold").fontSize(6.8).text(dayStatusLabel(d.effectiveStatus), m + dCols[0].w + dCols[1].w + 6, ry + 5, { width: dCols[2].w - 14, align: "center" });
    doc.fillColor("#18181B").font("Helvetica").fontSize(7.2).text(body, m + dCols[0].w + dCols[1].w + dCols[2].w + 4, ry + 4, { width: dCols[3].w - 8, height: h - 6, ellipsis: true });
    doc.fillColor("#52525B").text(blk, m + dCols[0].w + dCols[1].w + dCols[2].w + dCols[3].w + 4, ry + 4, { width: dCols[4].w - 8, height: h - 6, ellipsis: true });
    doc.y = ry + h;
  });

  // Page numbers
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc
      .fillColor("#71717A")
      .font("Helvetica")
      .fontSize(7.5)
      .text(pdfSafe(`Trackmate Individual Report: ${member.name}  |  ${mLabel}  |  Page ${i + 1} of ${range.count}`), m, pageH - 22, { width: contentW, align: "center" });
  }
  doc.end();
  return done;
}
