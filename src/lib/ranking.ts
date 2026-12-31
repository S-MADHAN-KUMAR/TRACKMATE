export type RankPeriod = "all" | "90d" | "30d";

export const RANK_PERIODS: { value: RankPeriod; label: string; days: number | null }[] = [
  { value: "all", label: "All time", days: null },
  { value: "90d", label: "Last 90 days", days: 90 },
  { value: "30d", label: "Last 30 days", days: 30 },
];

export function parseRankPeriod(raw?: string | null): RankPeriod {
  if (raw === "30d" || raw === "90d") return raw;
  return "all";
}

export function periodLabel(period: RankPeriod): string {
  return RANK_PERIODS.find((p) => p.value === period)?.label ?? "All time";
}

export function periodCutoff(period: RankPeriod, now: Date): Date | null {
  const days = RANK_PERIODS.find((p) => p.value === period)?.days;
  if (!days) return null;
  return new Date(now.getTime() - days * 86_400_000);
}

/** Composite weights summing to 1.0 (scaled to 0–1000 points). */
export const RANK_WEIGHTS = {
  impact: 0.4,
  speed: 0.2,
  onTime: 0.2,
  quality: 0.2,
} as const;

export const RANK_MAX_POINTS = {
  impact: Math.round(RANK_WEIGHTS.impact * 1000),
  speed: Math.round(RANK_WEIGHTS.speed * 1000),
  onTime: Math.round(RANK_WEIGHTS.onTime * 1000),
  quality: Math.round(RANK_WEIGHTS.quality * 1000),
  total: 1000,
} as const;

/** Business-value / complexity weight by issue priority (1=Urgent .. 4=Low, 0=No priority). */
export const PRIORITY_WEIGHT: Record<number, number> = {
  1: 2.0,
  2: 1.5,
  3: 1.0,
  0: 1.0,
  4: 0.7,
};

/** Expected cycle-time target (hours) by issue priority. */
export const TARGET_HOURS: Record<number, number> = {
  1: 8,
  2: 24,
  3: 72,
  0: 72,
  4: 120,
};

/** Minimum team baseline impact so tiny teams don't inflate 1–2 tickets to a perfect 400/400. */
export const MIN_IMPACT_ANCHOR = 3.0;

/** Recency decay keeps older completions valuable (floor 0.60) while favoring recent output. */
export const RECENCY_HALF_LIFE_DAYS = 90;
export const RECENCY_FLOOR = 0.6;

/** Reopen quality penalty prevents rushing tickets to Done prematurely. */
export const REOPEN_PENALTY = 0.25;
export const REOPEN_FLOOR = 0.55;

/** Bayesian confidence priors stabilize small sample sizes. */
export const SPEED_PRIOR_SCORE = 60;
export const SPEED_PRIOR_WEIGHT = 2;
export const SPEED_LOG_DECAY = 0.55;
export const SPEED_FLOOR = 0.15;

export const ONTIME_PRIOR_RATE = 0.7;
export const ONTIME_PRIOR_WEIGHT = 3;

export const QUALITY_PRIOR_RATE = 0.8;
export const QUALITY_PRIOR_WEIGHT = 2;

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export function priorityWeightFor(priority: number): number {
  return PRIORITY_WEIGHT[priority] ?? 1.0;
}

export function targetHoursFor(priority: number): number {
  return TARGET_HOURS[priority] ?? 72;
}

/** Smooth log-scaled cycle efficiency in [0.15, 1.0] relative to priority target hours. */
export function speedEfficiencyFor(durationMs: number, priority: number): number {
  const hours = Math.max(0, durationMs) / HOUR_MS;
  const target = targetHoursFor(priority);
  const ratio = hours / target;
  if (ratio <= 1) return 1.0;
  return Math.max(SPEED_FLOOR, 1 / (1 + SPEED_LOG_DECAY * Math.log(ratio)));
}

/** Exponential recency factor in [0.60, 1.0] with a 90-day half-life. */
export function recencyWeightFor(doneAt: Date, now: Date): number {
  const ageDays = Math.max(0, (now.getTime() - doneAt.getTime()) / DAY_MS);
  return RECENCY_FLOOR + (1 - RECENCY_FLOOR) * Math.exp((-Math.LN2 * ageDays) / RECENCY_HALF_LIFE_DAYS);
}

/** Multiplicative penalty for tickets reopened after being marked Done. */
export function reopenMultiplierFor(reopens: number): number {
  if (reopens <= 0) return 1.0;
  return Math.max(REOPEN_FLOOR, 1 - REOPEN_PENALTY * reopens);
}

export type PerformanceTier = "Top Performer" | "High Performer" | "Consistent" | "Building" | "No completions";
export type ConfidenceLevel = "High" | "Medium" | "Low" | "None";

export function tierFor(score: number, completed: number): PerformanceTier {
  if (completed <= 0 || score <= 0) return "No completions";
  if (score >= 800) return "Top Performer";
  if (score >= 650) return "High Performer";
  if (score >= 450) return "Consistent";
  return "Building";
}

export function confidenceFor(completed: number): ConfidenceLevel {
  if (completed >= 5) return "High";
  if (completed >= 2) return "Medium";
  if (completed === 1) return "Low";
  return "None";
}

export function formatDurationMs(ms: number | null): string {
  if (ms === null) return "—";
  if (ms < 60_000) return "<1m";
  if (ms < HOUR_MS) return `${Math.round(ms / 60_000)}m`;
  if (ms < DAY_MS) {
    const h = ms / HOUR_MS;
    return `${h < 10 ? h.toFixed(1).replace(/\.0$/, "") : Math.round(h)}h`;
  }
  const d = ms / DAY_MS;
  return `${d.toFixed(1).replace(/\.0$/, "")}d`;
}

export type ExplainInput = {
  rank: number;
  teamKey: string;
  teamMaxImpact: number;
  completed: number;
  urgentOrHigh: number;
  reopened: number;
  reopenedOpen: number;
  withDueDate: number;
  onTime: number;
  weightedImpact: number;
  firstTimeRightPct: number | null;
  onTimePct: number | null;
  avgCycleMs: number | null;
  usedCycleTimeCount: number;
  avgSpeedEffPct: number | null;
  impactScore: number;
  speedScore: number;
  onTimeScore: number;
  qualityScore: number;
  score: number;
};

/** Generates transparent, factual reasons and cautions explaining a member's ranking. */
export function explainRankEntry(e: ExplainInput): { reasons: string[]; cautions: string[]; summary: string } {
  if (e.completed === 0) {
    return {
      reasons: [],
      cautions: ["No completed issues in this window yet."],
      summary: "No completed issues recorded in the selected period, so score is 0 until work is marked Done.",
    };
  }

  const reasons: string[] = [];
  const cautions: string[] = [];

  if (e.teamMaxImpact > 0 && Math.abs(e.weightedImpact - e.teamMaxImpact) < 0.01) {
    reasons.push(
      `Highest weighted impact in ${e.teamKey} (${e.weightedImpact.toFixed(1)} pts across ${e.completed} ${e.completed === 1 ? "issue" : "issues"}${
        e.urgentOrHigh > 0 ? `, ${e.urgentOrHigh} Urgent/High` : ""
      })`,
    );
  } else if (e.urgentOrHigh > 0) {
    reasons.push(
      `High-value delivery: ${e.urgentOrHigh} of ${e.completed} completed ${e.completed === 1 ? "issue was" : "issues were"} Urgent or High priority`,
    );
  } else {
    reasons.push(
      `Delivered ${e.completed} completed ${e.completed === 1 ? "issue" : "issues"} (${e.weightedImpact.toFixed(1)} weighted impact pts)`,
    );
  }

  if (e.avgSpeedEffPct !== null) {
    const timeLabel = e.usedCycleTimeCount > 0 ? "avg cycle time" : "avg close time";
    if (e.avgSpeedEffPct >= 85) {
      reasons.push(`Fast turnaround: ${e.avgSpeedEffPct}% efficiency vs target (${formatDurationMs(e.avgCycleMs)} ${timeLabel})`);
    } else if (e.avgSpeedEffPct >= 65) {
      reasons.push(`Steady turnaround: ${e.avgSpeedEffPct}% efficiency vs target (${formatDurationMs(e.avgCycleMs)} ${timeLabel})`);
    } else {
      cautions.push(`Turnaround averaged ${formatDurationMs(e.avgCycleMs)} (${e.avgSpeedEffPct}% vs priority target).`);
    }
  }

  if (e.withDueDate > 0 && e.onTimePct !== null) {
    if (e.onTimePct >= 80) {
      reasons.push(`Reliable deadlines: ${e.onTime}/${e.withDueDate} met due date (${e.onTimePct}%)`);
    } else {
      cautions.push(`Missed ${e.withDueDate - e.onTime} of ${e.withDueDate} due dates (${e.onTimePct}% on time).`);
    }
  } else {
    cautions.push("No due dates set on completed issues (neutral 70% Bayesian baseline applied).");
  }

  if (e.reopened === 0 && e.reopenedOpen === 0) {
    reasons.push("Clean execution: 100% first-time-right with 0 reopened issues");
  } else {
    const totalReopened = e.reopened + e.reopenedOpen;
    cautions.push(
      `${totalReopened} ${totalReopened === 1 ? "issue was" : "issues were"} reopened after Done${
        e.reopenedOpen > 0 ? ` (${e.reopenedOpen} still open)` : ""
      }.`,
    );
  }

  if (e.completed === 1) {
    cautions.push("Small sample size (1 issue) — Bayesian smoothing moderated speed, deadline, and quality scores.");
  }

  const parts: string[] = [];
  if (e.rank === 1) {
    parts.push(`Leads ${e.teamKey} with ${e.score}/1000`);
  } else {
    parts.push(`Ranked #${e.rank} in ${e.teamKey} with ${e.score}/1000`);
  }
  const strengths: string[] = [];
  if (e.impactScore >= 280) strengths.push(`weighted impact (${e.impactScore}/400)`);
  if (e.speedScore >= 150) strengths.push(`cycle efficiency (${e.speedScore}/200)`);
  if (e.onTimeScore >= 150) strengths.push(`on-time delivery (${e.onTimeScore}/200)`);
  if (e.qualityScore >= 165) strengths.push(`first-time-right quality (${e.qualityScore}/200)`);

  if (strengths.length > 0) {
    parts.push(`driven by ${strengths.join(", ")}`);
  } else {
    parts.push(
      `from ${e.completed} completed ${e.completed === 1 ? "issue" : "issues"} (${e.weightedImpact.toFixed(1)} impact pts)`,
    );
  }

  return {
    reasons,
    cautions,
    summary: `${parts.join(", ")}.`,
  };
}

export const RANK_METHODOLOGY_ROWS: Array<{ factor: string; weight: string; rule: string; purpose: string }> = [
  {
    factor: "Weighted Impact",
    weight: "40% (0–400 pts)",
    rule: "Sum of (Priority weight × Reopen multiplier × Recency factor), divided by max(team max impact, 3.0).",
    purpose: "Rewards high-value throughput over raw ticket count so closing trivial tasks cannot outrank critical work.",
  },
  {
    factor: "Priority Weights",
    weight: "Multiplier",
    rule: "Urgent: 2.0× · High: 1.5× · Medium / None: 1.0× · Low: 0.7×.",
    purpose: "Prevents cherry-picking easy low-priority tickets to inflate volume.",
  },
  {
    factor: "Recency Weighting",
    weight: "Multiplier",
    rule: "Exponential half-life of 90 days, floored at 0.60× for older completed tickets.",
    purpose: "Keeps historical contributions valued while giving recent delivery greater weight.",
  },
  {
    factor: "Cycle Speed Efficiency",
    weight: "20% (0–200 pts)",
    rule: "Uses active cycle time (In progress/In review → Done) when logged, else lead time (Created → Done). Targets: Urgent 8h, High 24h, Medium/None 72h, Low 120h. If over target, decays smoothly via 1 / (1 + 0.55 × ln(ratio)), floored at 15%. Bayesian smoothed toward 60% (m=2).",
    purpose: "Rewards finishing within expected targets without encouraging rushed closures or letting one old bug ruin an average.",
  },
  {
    factor: "On-Time Reliability",
    weight: "20% (0–200 pts)",
    rule: "Beta-Binomial Bayesian rate: (onTime + 3 × 0.70) / (withDueDate + 3). Issues without due dates stay neutral at 70%.",
    purpose: "Rewards meeting commitments while stopping 1-for-1 samples from beating reliable high-volume contributors.",
  },
  {
    factor: "First-Time-Right Quality",
    weight: "20% (0–200 pts)",
    rule: "Counts issues reopened after Done (excluding Canceled). Each reopened ticket reduces its impact weight by 25% (floor 55%) and lowers quality rate: (cleanCompleted + 2 × 0.80) / (completed + reopenedOpen + 2).",
    purpose: "Discourages premature Done dumps and rewards clean, lasting fixes.",
  },
  {
    factor: "Zero Completions",
    weight: "Gate",
    rule: "Members with 0 completed issues in the selected period always receive 0 / 1000.",
    purpose: "Ensures Bayesian baseline priors never grant free points to inactive contributors.",
  },
  {
    factor: "Tie-Breakers",
    weight: "Ordering",
    rule: "1) Total Score → 2) Weighted Impact → 3) Completed Count → 4) First-Time-Right % → 5) Fastest Avg Cycle Time → 6) Name.",
    purpose: "Deterministic, fair ordering when scores match.",
  },
];
