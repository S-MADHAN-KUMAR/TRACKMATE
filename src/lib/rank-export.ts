import "server-only";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { formatDurationMs, periodLabel, RANK_METHODOLOGY_ROWS, type RankPeriod } from "./ranking";
import type { TeamRankBoard } from "./services/access";

type ExportOptions = {
  period: RankPeriod;
  exportedBy: string;
  exportedAt: Date;
};

/** Neutralizes spreadsheet formula injection on user-supplied text. */
function safeCell(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) return `'${value}`;
  return value;
}

/** Ensures strings render cleanly in PDFKit's standard WinAnsi Helvetica font. */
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
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
}

function whyText(reasons: string[], cautions: string[]): string {
  const parts: string[] = [];
  if (reasons.length) parts.push(reasons.join("; "));
  if (cautions.length) parts.push(`Notes: ${cautions.join(" ")}`);
  return parts.join(" | ");
}

function formatTimestamp(date: Date): string {
  return date.toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

function rankFillArgb(rank: number): string | null {
  if (rank === 1) return "FFFEF3C7"; // amber-100
  if (rank === 2) return "FFF1F5F9"; // slate-100
  if (rank === 3) return "FFFFEDD5"; // orange-100
  return null;
}

/** Builds a styled multi-sheet Excel workbook explaining top performers and ranking factors. */
export async function buildRankWorkbook(boards: TeamRankBoard[], options: ExportOptions): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Trackmate";
  wb.created = options.exportedAt;
  wb.modified = options.exportedAt;

  const pLabel = periodLabel(options.period);
  const tsLabel = formatTimestamp(options.exportedAt);

  // Sheet 1: Top Performers (detailed per-member breakdown + "why")
  const ws = wb.addWorksheet("Top Performers", {
    views: [{ state: "frozen", ySplit: 4 }],
  });

  ws.mergeCells("A1:U1");
  const titleCell = ws.getCell("A1");
  titleCell.value = "Trackmate - Top Performers Report";
  titleCell.font = { size: 16, bold: true, color: { argb: "FFFFFFFF" } };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF18181B" } };
  titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.getRow(1).height = 30;

  ws.mergeCells("A2:U2");
  const metaCell = ws.getCell("A2");
  metaCell.value = safeCell(
    `Period: ${pLabel}  |  Generated: ${tsLabel}  |  Exported by: ${options.exportedBy}  |  Teams: ${boards.length}  |  Scoring: 4-Pillar Composite (0-1000)`,
  );
  metaCell.font = { size: 10, italic: true, color: { argb: "FF52525B" } };
  metaCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F4F5" } };
  metaCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.getRow(2).height = 20;

  ws.getRow(3).height = 8;

  const columns: Array<{ header: string; key: string; width: number; numFmt?: string; align?: ExcelJS.Alignment["horizontal"] }> = [
    { header: "Team", key: "team", width: 20 },
    { header: "Key", key: "key", width: 10, align: "center" },
    { header: "Rank", key: "rank", width: 8, align: "center" },
    { header: "Member", key: "name", width: 22 },
    { header: "Username", key: "username", width: 16 },
    { header: "Role", key: "role", width: 10, align: "center" },
    { header: "Tier", key: "tier", width: 16, align: "center" },
    { header: "Confidence", key: "confidence", width: 12, align: "center" },
    { header: "Score (/1000)", key: "score", width: 14, numFmt: "#,##0", align: "right" },
    { header: "Impact (/400)", key: "impact", width: 13, numFmt: "#,##0", align: "right" },
    { header: "Speed (/200)", key: "speed", width: 12, numFmt: "#,##0", align: "right" },
    { header: "On-Time (/200)", key: "onTimeScore", width: 14, numFmt: "#,##0", align: "right" },
    { header: "Quality (/200)", key: "quality", width: 13, numFmt: "#,##0", align: "right" },
    { header: "Completed", key: "completed", width: 11, numFmt: "#,##0", align: "right" },
    { header: "Urgent/High", key: "urgentOrHigh", width: 12, numFmt: "#,##0", align: "right" },
    { header: "Reopened", key: "reopened", width: 10, numFmt: "#,##0", align: "right" },
    { header: "First-Time-Right", key: "ftr", width: 15, numFmt: "0%", align: "right" },
    { header: "On-Time Rate", key: "onTimeRate", width: 14, numFmt: "0%", align: "right" },
    { header: "Avg Cycle Time", key: "cycle", width: 14, align: "right" },
    { header: "Weighted Impact", key: "weightedImpact", width: 15, numFmt: "0.00", align: "right" },
    { header: "Why They Are a Top Performer (and Notes)", key: "why", width: 62 },
  ];

  const headerRow = ws.getRow(4);
  columns.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = col.header;
    cell.font = { bold: true, size: 10, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF27272A" } };
    cell.alignment = { vertical: "middle", horizontal: col.align ?? "left", wrapText: true };
    cell.border = {
      bottom: { style: "medium", color: { argb: "FFF59E0B" } },
      right: { style: "thin", color: { argb: "FF3F3F46" } },
    };
    ws.getColumn(i + 1).width = col.width;
  });
  headerRow.height = 26;

  let rowIdx = 5;
  for (const board of boards) {
    for (const e of board.entries) {
      const r = ws.getRow(rowIdx);
      const values = [
        safeCell(board.name),
        safeCell(board.key),
        e.rank,
        safeCell(e.name),
        safeCell(`@${e.username}`),
        e.role === "admin" ? "Admin" : "Member",
        e.tier,
        e.confidence,
        e.score,
        e.impactScore,
        e.speedScore,
        e.onTimeScore,
        e.qualityScore,
        e.completed,
        e.urgentOrHigh,
        e.reopened + e.reopenedOpen,
        e.firstTimeRightPct === null ? null : e.firstTimeRightPct / 100,
        e.onTimePct === null ? null : e.onTimePct / 100,
        formatDurationMs(e.avgCycleMs),
        e.weightedImpact,
        safeCell(`${e.summary} ${whyText(e.reasons, e.cautions)}`.trim()),
      ];

      const highlight = e.completed > 0 ? rankFillArgb(e.rank) : null;
      const zebra = rowIdx % 2 === 0 ? "FFFAFAFA" : "FFFFFFFF";

      values.forEach((val, colIdx) => {
        const col = columns[colIdx];
        const cell = r.getCell(colIdx + 1);
        cell.value = val ?? "—";
        cell.font = {
          size: 9.5,
          bold: colIdx === 2 || colIdx === 8 || (colIdx === 3 && e.rank <= 3 && e.completed > 0),
          color: { argb: colIdx === 2 && e.rank === 1 && e.completed > 0 ? "FF92400E" : "FF18181B" },
        };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: highlight ?? zebra } };
        cell.alignment = {
          vertical: "top",
          horizontal: col.align ?? "left",
          wrapText: colIdx === 20,
        };
        if (val !== null && col.numFmt) cell.numFmt = col.numFmt;
        cell.border = {
          bottom: { style: "thin", color: { argb: "FFE4E4E7" } },
          right: { style: "thin", color: { argb: "FFF4F4F5" } },
        };
      });

      r.height = Math.max(24, Math.min(84, Math.ceil(String(values[20]).length / 68) * 14 + 10));
      rowIdx += 1;
    }
  }

  ws.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: Math.max(4, rowIdx - 1), column: columns.length },
  };

  // Sheet 2: Team Summary
  const ts = wb.addWorksheet("Team Summary", { views: [{ state: "frozen", ySplit: 2 }] });
  const tCols = [
    { header: "Team", width: 22 },
    { header: "Key", width: 10 },
    { header: "Members", width: 10 },
    { header: "Active (>0 done)", width: 16 },
    { header: "Completed Issues", width: 16 },
    { header: "Open Issues", width: 13 },
    { header: "Avg Score", width: 12 },
    { header: "Impact Anchor", width: 14 },
    { header: "Top Performer", width: 22 },
    { header: "Top Score", width: 12 },
    { header: "Why #1 Leads", width: 58 },
  ];
  ts.mergeCells("A1:K1");
  const tTitle = ts.getCell("A1");
  tTitle.value = `Team Summary - ${pLabel} (${tsLabel})`;
  tTitle.font = { size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  tTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF18181B" } };
  tTitle.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ts.getRow(1).height = 26;

  const tHead = ts.getRow(2);
  tCols.forEach((c, idx) => {
    const cell = tHead.getCell(idx + 1);
    cell.value = c.header;
    cell.font = { bold: true, size: 10, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF27272A" } };
    cell.alignment = { vertical: "middle", horizontal: "left" };
    cell.border = { bottom: { style: "medium", color: { argb: "FFF59E0B" } } };
    ts.getColumn(idx + 1).width = c.width;
  });
  tHead.height = 24;

  boards.forEach((board, idx) => {
    const row = ts.getRow(idx + 3);
    const active = board.entries.filter((e) => e.completed > 0);
    const totalOpen = board.entries.reduce((sum, e) => sum + e.open, 0);
    const avgScore = active.length ? Math.round(active.reduce((s, e) => s + e.score, 0) / active.length) : 0;
    const leader = active[0];
    const vals = [
      safeCell(board.name),
      safeCell(board.key),
      board.entries.length,
      active.length,
      board.totalCompleted,
      totalOpen,
      avgScore,
      board.impactAnchor,
      leader ? safeCell(`${leader.name} (@${leader.username})`) : "—",
      leader ? leader.score : 0,
      leader ? safeCell(`${leader.summary} ${leader.reasons.join("; ")}`.trim()) : "No completed issues yet.",
    ];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { size: 9.5, color: { argb: "FF18181B" }, bold: cIdx === 0 || cIdx === 9 };
      cell.alignment = { vertical: "top", wrapText: cIdx === 10 };
      if (cIdx === 7) cell.numFmt = "0.00";
      cell.border = { bottom: { style: "thin", color: { argb: "FFE4E4E7" } } };
    });
    row.height = Math.max(24, Math.ceil(String(vals[10]).length / 64) * 14 + 10);
  });

  // Sheet 3: Methodology
  const ms = wb.addWorksheet("Methodology", { views: [{ state: "frozen", ySplit: 2 }] });
  ms.mergeCells("A1:D1");
  const mTitle = ms.getCell("A1");
  mTitle.value = "Scoring Algorithm & Anti-Gaming Methodology";
  mTitle.font = { size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  mTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF18181B" } };
  mTitle.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ms.getRow(1).height = 26;

  const mCols = [
    { header: "Component", width: 26 },
    { header: "Weight / Type", width: 18 },
    { header: "Formula / Rule", width: 58 },
    { header: "Why It Prevents Gaming & Bias", width: 48 },
  ];
  const mHead = ms.getRow(2);
  mCols.forEach((c, idx) => {
    const cell = mHead.getCell(idx + 1);
    cell.value = c.header;
    cell.font = { bold: true, size: 10, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF27272A" } };
    cell.border = { bottom: { style: "medium", color: { argb: "FFF59E0B" } } };
    ms.getColumn(idx + 1).width = c.width;
  });
  mHead.height = 24;

  RANK_METHODOLOGY_ROWS.forEach((item, idx) => {
    const row = ms.getRow(idx + 3);
    const vals = [item.factor, item.weight, item.rule, item.purpose];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { size: 9.5, bold: cIdx === 0, color: { argb: "FF18181B" } };
      cell.alignment = { vertical: "top", wrapText: true };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: idx % 2 === 0 ? "FFFFFFFF" : "FFFAFAFA" } };
      cell.border = { bottom: { style: "thin", color: { argb: "FFE4E4E7" } } };
    });
    row.height = 44;
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

/** Builds an A4 landscape executive PDF report explaining top performers and methodology. */
export async function buildRankPdf(boards: TeamRankBoard[], options: ExportOptions): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    layout: "landscape",
    margin: 36,
    bufferPages: true,
    info: {
      Title: `Trackmate Top Performers Report (${periodLabel(options.period)})`,
      Author: options.exportedBy,
      Creator: "Trackmate",
    },
  });

  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const pageW = doc.page.width;
  const pageH = doc.page.height;
  const margin = 36;
  const contentW = pageW - margin * 2;
  const bottomLimit = pageH - 42;
  const pLabel = periodLabel(options.period);
  const tsLabel = formatTimestamp(options.exportedAt);

  const ensureSpace = (needed: number) => {
    if (doc.y + needed > bottomLimit) {
      doc.addPage();
    }
  };

  // Header banner
  doc.rect(margin, margin, contentW, 58).fill("#18181B");
  doc.rect(margin, margin + 55, contentW, 3).fill("#F59E0B");
  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(19).text("Trackmate - Top Performers Report", margin + 16, margin + 13);
  doc
    .fillColor("#D4D4D8")
    .font("Helvetica")
    .fontSize(9.5)
    .text(pdfSafe(`Window: ${pLabel}   |   Generated: ${tsLabel}   |   Exported by: ${options.exportedBy}`), margin + 16, margin + 37);

  doc.y = margin + 72;

  // Executive KPI cards
  const totalMembers = boards.reduce((sum, b) => sum + b.entries.length, 0);
  const totalCompleted = boards.reduce((sum, b) => sum + b.totalCompleted, 0);
  const allActive = boards.flatMap((b) => b.entries.filter((e) => e.completed > 0));
  const topScore = allActive.length ? Math.max(...allActive.map((e) => e.score)) : 0;

  const kpis = [
    { label: "Teams Included", value: String(boards.length) },
    { label: "Ranked Members", value: String(totalMembers) },
    { label: "Completed Issues", value: String(totalCompleted) },
    { label: "Highest Score", value: `${topScore} / 1000` },
  ];
  const kpiGap = 10;
  const kpiW = (contentW - kpiGap * (kpis.length - 1)) / kpis.length;
  const kpiY = doc.y;
  kpis.forEach((k, i) => {
    const x = margin + i * (kpiW + kpiGap);
    doc.roundedRect(x, kpiY, kpiW, 44, 6).fillAndStroke("#F8FAFC", "#E4E4E7");
    doc.fillColor("#71717A").font("Helvetica").fontSize(8).text(k.label.toUpperCase(), x + 10, kpiY + 8, { width: kpiW - 20 });
    doc.fillColor("#18181B").font("Helvetica-Bold").fontSize(15).text(k.value, x + 10, kpiY + 21, { width: kpiW - 20 });
  });
  doc.y = kpiY + 58;

  if (!boards.length) {
    doc.fillColor("#52525B").font("Helvetica").fontSize(11).text("No active teams found for this report.", margin, doc.y);
  }

  for (const board of boards) {
    ensureSpace(120);

    // Team header bar
    const hy = doc.y;
    doc.rect(margin, hy, contentW, 24).fill("#F4F4F5");
    doc.rect(margin, hy, 4, 24).fill(board.color || "#3B82F6");
    doc.fillColor("#18181B").font("Helvetica-Bold").fontSize(12).text(pdfSafe(`${board.name} (${board.key})`), margin + 12, hy + 6);
    doc
      .fillColor("#52525B")
      .font("Helvetica")
      .fontSize(8.5)
      .text(
        pdfSafe(`${board.totalCompleted} completed  |  ${board.entries.length} members  |  Impact anchor: ${board.impactAnchor.toFixed(1)} pts`),
        margin + 200,
        hy + 7.5,
        { width: contentW - 212, align: "right" },
      );
    doc.y = hy + 32;

    if (!board.entries.length) {
      doc.fillColor("#71717A").font("Helvetica-Oblique").fontSize(9).text("No active members in this team.", margin + 4, doc.y);
      doc.y += 18;
      continue;
    }

    // Top 3 Spotlight Cards
    const spotlight = board.entries.filter((e) => e.completed > 0).slice(0, 3);
    if (spotlight.length > 0) {
      ensureSpace(128);
      const gap = 10;
      const cardW = (contentW - gap * 2) / 3;
      const sy = doc.y;
      let maxCardH = 106;

      // Measure required height first
      spotlight.forEach((e) => {
        const whyBody = pdfSafe([e.summary, ...e.reasons.slice(0, 2)].join(" "));
        doc.font("Helvetica").fontSize(7.6);
        const h = doc.heightOfString(whyBody, { width: cardW - 18 });
        maxCardH = Math.max(maxCardH, 68 + h + 10);
      });
      maxCardH = Math.min(maxCardH, 165);

      spotlight.forEach((e, idx) => {
        const x = margin + idx * (cardW + gap);
        const accent = e.rank === 1 ? "#D97706" : e.rank === 2 ? "#64748B" : "#9A3412";
        const bg = e.rank === 1 ? "#FFFBEB" : "#FFFFFF";
        doc.roundedRect(x, sy, cardW, maxCardH, 6).fillAndStroke(bg, e.rank === 1 ? "#F59E0B" : "#E4E4E7");

        // Rank badge
        doc.roundedRect(x + 9, sy + 9, 28, 16, 4).fill(accent);
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(8.5).text(`#${e.rank}`, x + 9, sy + 13, { width: 28, align: "center" });

        // Name & score
        doc.fillColor("#18181B").font("Helvetica-Bold").fontSize(10.5).text(pdfSafe(e.name), x + 43, sy + 8, { width: cardW - 102, lineBreak: false, ellipsis: true });
        doc.fillColor("#71717A").font("Helvetica").fontSize(7.5).text(pdfSafe(`@${e.username}  |  ${e.tier} (${e.confidence} conf.)`), x + 43, sy + 21, { width: cardW - 102, lineBreak: false, ellipsis: true });
        doc.fillColor("#18181B").font("Helvetica-Bold").fontSize(13).text(String(e.score), x + cardW - 56, sy + 9, { width: 47, align: "right" });
        doc.fillColor("#71717A").font("Helvetica").fontSize(6.5).text("/ 1000", x + cardW - 56, sy + 23, { width: 47, align: "right" });

        // 4 mini pillar chips
        const pillars = [
          `Imp ${e.impactScore}`,
          `Spd ${e.speedScore}`,
          `OT ${e.onTimeScore}`,
          `Qual ${e.qualityScore}`,
        ];
        const pw = (cardW - 18 - 9) / 4;
        pillars.forEach((txt, pIdx) => {
          const px = x + 9 + pIdx * (pw + 3);
          doc.roundedRect(px, sy + 36, pw, 15, 3).fill("#F4F4F5");
          doc.fillColor("#3F3F46").font("Helvetica-Bold").fontSize(6.8).text(txt, px, sy + 40.5, { width: pw, align: "center" });
        });

        doc.fillColor("#3F3F46").font("Helvetica-Bold").fontSize(7).text("WHY THEY RANK HERE", x + 9, sy + 57);
        const whyBody = pdfSafe([e.summary, ...e.reasons.slice(0, 2)].join(" "));
        doc.fillColor("#52525B").font("Helvetica").fontSize(7.5).text(whyBody, x + 9, sy + 67, {
          width: cardW - 18,
          height: maxCardH - 74,
          ellipsis: true,
        });
      });
      doc.y = sy + maxCardH + 12;
    }

    // Full ranking table
    const cols = [
      { label: "#", w: 28, align: "center" as const },
      { label: "Member", w: 118, align: "left" as const },
      { label: "Score", w: 46, align: "right" as const },
      { label: "Imp", w: 36, align: "right" as const },
      { label: "Spd", w: 36, align: "right" as const },
      { label: "OT", w: 36, align: "right" as const },
      { label: "Qual", w: 36, align: "right" as const },
      { label: "Done", w: 36, align: "right" as const },
      { label: "FTR", w: 38, align: "right" as const },
      { label: "Cycle", w: 44, align: "right" as const },
      { label: "Why / Key Evidence", w: contentW - 454, align: "left" as const },
    ];

    const drawTableHeader = () => {
      ensureSpace(34);
      const ty = doc.y;
      doc.rect(margin, ty, contentW, 18).fill("#27272A");
      let cx = margin;
      cols.forEach((c) => {
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(7.5).text(c.label, cx + 4, ty + 5.5, { width: c.w - 8, align: c.align });
        cx += c.w;
      });
      doc.y = ty + 18;
    };

    drawTableHeader();

    board.entries.forEach((e, idx) => {
      const evidence = pdfSafe(whyText(e.reasons, e.cautions) || e.summary);
      doc.font("Helvetica").fontSize(7.3);
      const rowH = Math.max(20, Math.min(54, doc.heightOfString(evidence, { width: cols[10].w - 8 }) + 9));
      if (doc.y + rowH > bottomLimit) {
        doc.addPage();
        drawTableHeader();
      }
      const ry = doc.y;
      const fill = e.completed > 0 && e.rank === 1 ? "#FFFBEB" : idx % 2 === 1 ? "#FAFAFA" : "#FFFFFF";
      doc.rect(margin, ry, contentW, rowH).fill(fill);
      doc.moveTo(margin, ry + rowH).lineTo(margin + contentW, ry + rowH).lineWidth(0.5).strokeColor("#E4E4E7").stroke();

      const cells = [
        `#${e.rank}`,
        pdfSafe(`${e.name} (@${e.username})`),
        String(e.score),
        String(e.impactScore),
        String(e.speedScore),
        String(e.onTimeScore),
        String(e.qualityScore),
        String(e.completed),
        e.firstTimeRightPct === null ? "-" : `${e.firstTimeRightPct}%`,
        pdfSafe(formatDurationMs(e.avgCycleMs)),
        evidence,
      ];

      let cx = margin;
      cells.forEach((val, cIdx) => {
        const col = cols[cIdx];
        doc
          .fillColor(cIdx === 2 || cIdx === 0 ? "#18181B" : "#3F3F46")
          .font(cIdx === 0 || cIdx === 2 ? "Helvetica-Bold" : "Helvetica")
          .fontSize(cIdx === 10 ? 7.1 : 7.5)
          .text(val, cx + 4, ry + 5, { width: col.w - 8, height: rowH - 7, align: col.align, ellipsis: true });
        cx += col.w;
      });
      doc.y = ry + rowH;
    });

    doc.y += 16;
  }

  // Methodology page/section
  ensureSpace(190);
  doc.rect(margin, doc.y, contentW, 22).fill("#18181B");
  doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(10.5).text("Scoring Methodology & Anti-Gaming Safeguards", margin + 10, doc.y + 6);
  doc.y += 28;

  RANK_METHODOLOGY_ROWS.forEach((item, idx) => {
    const ruleText = pdfSafe(`${item.rule} ${item.purpose}`);
    doc.font("Helvetica").fontSize(7.6);
    const h = Math.max(22, doc.heightOfString(ruleText, { width: contentW - 210 }) + 8);
    if (doc.y + h > bottomLimit) doc.addPage();
    const y = doc.y;
    doc.rect(margin, y, contentW, h).fill(idx % 2 === 0 ? "#FFFFFF" : "#FAFAFA");
    doc.moveTo(margin, y + h).lineTo(margin + contentW, y + h).lineWidth(0.5).strokeColor("#E4E4E7").stroke();
    doc.fillColor("#18181B").font("Helvetica-Bold").fontSize(7.8).text(pdfSafe(item.factor), margin + 8, y + 5, { width: 120 });
    doc.fillColor("#B45309").font("Helvetica-Bold").fontSize(7.4).text(pdfSafe(item.weight), margin + 132, y + 5, { width: 68 });
    doc.fillColor("#3F3F46").font("Helvetica").fontSize(7.6).text(ruleText, margin + 204, y + 5, { width: contentW - 212 });
    doc.y = y + h;
  });

  // Page numbers on every page
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc
      .fillColor("#71717A")
      .font("Helvetica")
      .fontSize(7.5)
      .text(
        pdfSafe(`Trackmate Admin Export  |  ${pLabel}  |  Page ${i + 1} of ${range.count}`),
        margin,
        pageH - 24,
        { width: contentW, align: "center" },
      );
  }

  doc.end();
  return done;
}
