"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { RotateCcw } from "lucide-react";

/* ---- Deterministic noise & randomness utilities (from user-provided 21st.dev snippet) ---- */

/** Mulberry32: small seeded PRNG. `rng(seed)()` returns 0..1. */
export function rng(seed: number | string): () => number {
  let a = typeof seed === "number" ? seed >>> 0 : hashString(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

const GRAD3 = [
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
  [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
  [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
] as const;

/** Seeded 3D simplex noise, range about -1..1. */
export function simplex3(seed: number | string = 1) {
  const r = rng(seed);
  const p = new Uint8Array(512);
  const base = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [base[i], base[j]] = [base[j]!, base[i]!];
  }
  for (let i = 0; i < 512; i++) p[i] = base[i & 255]!;
  const F3 = 1 / 3;
  const G3 = 1 / 6;
  return (x: number, y: number, z: number): number => {
    const s = (x + y + z) * F3;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const k = Math.floor(z + s);
    const t = (i + j + k) * G3;
    const x0 = x - (i - t);
    const y0 = y - (j - t);
    const z0 = z - (k - t);
    let i1, j1, k1, i2, j2, k2;
    if (x0 >= y0) {
      if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
      else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; }
      else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
    } else {
      if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; }
      else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; }
      else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
    }
    const pts = [
      [x0, y0, z0, 0, 0, 0],
      [x0 - i1 + G3, y0 - j1 + G3, z0 - k1 + G3, i1, j1, k1],
      [x0 - i2 + 2 * G3, y0 - j2 + 2 * G3, z0 - k2 + 2 * G3, i2, j2, k2],
      [x0 - 1 + 3 * G3, y0 - 1 + 3 * G3, z0 - 1 + 3 * G3, 1, 1, 1],
    ] as const;
    let n = 0;
    for (const [dx, dy, dz, a, b, c] of pts) {
      let tt = 0.6 - dx * dx - dy * dy - dz * dz;
      if (tt < 0) continue;
      const g = GRAD3[p[(i + a + p[(j + b + p[(k + c) & 255]!) & 255]!) & 255]! % 12]!;
      tt *= tt;
      n += tt * tt * (g[0] * dx + g[1] * dy + g[2] * dz);
    }
    return 32 * n;
  };
}

/** Fractal sum of simplex octaves. */
export function fbm3(
  noise: (x: number, y: number, z: number) => number,
  x: number,
  y: number,
  z: number,
  octaves = 4,
): number {
  let sum = 0;
  let amp = 0.5;
  let f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise(x * f, y * f, z * f);
    f *= 2;
    amp *= 0.5;
  }
  return sum;
}

/** Loop-safe time point on a circle. */
export function loopCircle(frame: number, duration: number, radius = 1): [number, number] {
  const a = (frame / duration) * Math.PI * 2;
  return [Math.cos(a) * radius, Math.sin(a) * radius];
}

/* ---------------- Interactive React + SVG Galton Board Chart (no Remotion needed) ---------------- */

export type GaltonBinItem = {
  id: string;
  name: string;
  value: number;
  detail?: string;
};

export type GaltonBin = {
  key: string;
  label: string;
  sublabel?: string;
  color?: string;
  items: GaltonBinItem[];
};

export type GaltonBoardChartProps = {
  title?: string;
  subtitle?: string;
  bins: GaltonBin[];
  unit?: string;
  seed?: string | number;
  className?: string;
};

const DEFAULT_BIN_COLORS = [
  "#71717a",
  "#3b82f6",
  "#0ea5e9",
  "#f59e0b",
  "#d97706",
];

type BallPlan = {
  id: string;
  binIndex: number;
  name: string;
  value: number;
  detail?: string;
  color: string;
  xs: number[];
  ys: number[];
  delay: number;
};

export function GaltonBoardChart({
  title = "Score distribution",
  subtitle = "Each bead represents a team member settling into their performance band.",
  bins,
  unit = "members",
  seed = "trackmate-galton",
  className = "",
}: GaltonBoardChartProps) {
  const reduce = useReducedMotion();
  const [replayKey, setReplayKey] = React.useState(0);
  const [hoveredBin, setHoveredBin] = React.useState<number | null>(null);

  const binCount = Math.max(1, bins.length);
  const rows = binCount - 1; // Classic Galton board has N-1 peg rows for N bins
  const totalItems = bins.reduce((s, b) => s + b.items.length, 0);
  const maxBinSize = Math.max(1, ...bins.map((b) => b.items.length));

  const W = 640;
  const PAD_X = 56;
  const PEG_TOP = 38;
  const PEG_STEP_Y = 30;
  const PEG_STEP_X = Math.min(82, (W - PAD_X * 2) / Math.max(1, binCount - 1));
  const BOARD_CX = W / 2;
  const BIN_TOP = PEG_TOP + Math.max(1, rows) * PEG_STEP_Y + 26;
  const BIN_H = 112;
  const LABEL_Y = BIN_TOP + BIN_H + 18;
  const H = LABEL_Y + 28;
  const BIN_W = Math.min(92, (W - PAD_X * 2) / binCount);
  const BINS_START_X = BOARD_CX - (BIN_W * binCount) / 2;

  const pegs = React.useMemo(() => {
    const list: Array<{ x: number; y: number; key: string }> = [];
    for (let r = 0; r < rows; r++) {
      const cols = r + 1;
      for (let c = 0; c < cols; c++) {
        list.push({
          key: `${r}-${c}`,
          x: BOARD_CX + (c - r / 2) * PEG_STEP_X,
          y: PEG_TOP + r * PEG_STEP_Y,
        });
      }
    }
    return list;
  }, [rows, BOARD_CX, PEG_STEP_X, PEG_TOP, PEG_STEP_Y]);

  // Deterministic bead trajectories that weave through the pegs and always settle in their truthful data bin.
  const balls = React.useMemo<BallPlan[]>(() => {
    const r = rng(`${seed}-${binCount}-${totalItems}`);
    const out: BallPlan[] = [];
    const stackHeight = new Array<number>(binCount).fill(0);
    const ballRadius = Math.max(5.5, Math.min(9, (BIN_W - 14) / (Math.min(maxBinSize, 4) * 2.15 + 0.5)));
    const colsPerBin = Math.max(1, Math.floor((BIN_W - 10) / (ballRadius * 2.15)));
    const rowGap = ballRadius * 2.15;

    bins.forEach((bin, bIdx) => {
      const color = bin.color ?? DEFAULT_BIN_COLORS[bIdx % DEFAULT_BIN_COLORS.length];
      bin.items.forEach((item) => {
        const slot = stackHeight[bIdx]++;
        const colInBin = slot % colsPerBin;
        const rowInBin = Math.floor(slot / colsPerBin);
        const totalInRow = Math.min(colsPerBin, bin.items.length - rowInBin * colsPerBin);
        const binCenterX = BINS_START_X + bIdx * BIN_W + BIN_W / 2;
        const finalX = binCenterX + (colInBin - (totalInRow - 1) / 2) * (ballRadius * 2.15);
        const finalY = Math.max(BIN_TOP + ballRadius + 4, BIN_TOP + BIN_H - ballRadius - 4 - rowInBin * rowGap);

        // Construct a valid sequence of `rows` left/right bounces with exactly `bIdx` right moves.
        const moves: number[] = Array.from({ length: rows }, (_, i) => (i < bIdx ? 1 : 0));
        for (let i = moves.length - 1; i > 0; i--) {
          const j = Math.floor(r() * (i + 1));
          [moves[i], moves[j]] = [moves[j], moves[i]];
        }

        const xs: number[] = [BOARD_CX + (r() - 0.5) * 4];
        const ys: number[] = [14];
        let rights = 0;
        for (let step = 0; step < rows; step++) {
          rights += moves[step];
          const px = BOARD_CX + (rights - (step + 1) / 2) * PEG_STEP_X;
          const py = PEG_TOP + step * PEG_STEP_Y + PEG_STEP_Y * 0.55;
          xs.push(px);
          ys.push(py);
        }
        xs.push(finalX);
        ys.push(BIN_TOP + 6);
        xs.push(finalX);
        ys.push(finalY);

        out.push({
          id: `${bIdx}-${item.id}`,
          binIndex: bIdx,
          name: item.name,
          value: item.value,
          detail: item.detail,
          color,
          xs,
          ys,
          delay: Math.min(1.4, out.length * 0.06),
        });
      });
    });

    return out;
  }, [bins, binCount, totalItems, maxBinSize, seed, rows, BOARD_CX, PEG_STEP_X, PEG_TOP, PEG_STEP_Y, BINS_START_X, BIN_W, BIN_TOP, BIN_H]);

  const activeBin = hoveredBin !== null ? bins[hoveredBin] : null;
  const ballRadius = Math.max(5.5, Math.min(8.5, (BIN_W - 14) / (Math.min(maxBinSize, 4) * 2.15 + 0.5)));

  return (
    <section className={`panel overflow-hidden ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--fy-border)] px-5 py-3.5">
        <div className="min-w-0">
          <h3 className="text-[15.5px] font-semibold tracking-[-0.015em]">{title}</h3>
          <p className="mt-0.5 text-[12.5px] text-[var(--fy-muted-fg)]">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-[var(--fy-muted)] px-2.5 py-1 text-[12px] font-medium tabular-nums text-[var(--fy-muted-fg)]">
            {totalItems} {unit}
          </span>
          {!reduce && totalItems > 0 ? (
            <button
              type="button"
              onClick={() => setReplayKey((k) => k + 1)}
              className="btn fy-ghost h-8 px-2.5 text-[12.5px]"
              aria-label="Replay Galton board animation"
            >
              <RotateCcw className="size-3.5" />
              Replay
            </button>
          ) : null}
        </div>
      </div>

      <div className="relative px-3 py-4 sm:px-5">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`${title}: ${bins.map((b) => `${b.label} ${b.items.length}`).join(", ")}`}
          className="mx-auto block h-auto w-full max-w-[700px]"
        >
          {/* Funnel spout */}
          <path
            d={`M ${BOARD_CX - 22} 6 L ${BOARD_CX - 10} 22 L ${BOARD_CX + 10} 22 L ${BOARD_CX + 22} 6`}
            fill="none"
            stroke="var(--fy-border)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Triangular peg lattice */}
          {pegs.map((peg) => (
            <circle
              key={peg.key}
              cx={peg.x}
              cy={peg.y}
              r={3.2}
              fill="var(--fy-muted-fg)"
              opacity={0.45}
            />
          ))}

          {/* Histogram bins */}
          {bins.map((bin, i) => {
            const x = BINS_START_X + i * BIN_W;
            const pct = totalItems > 0 ? bin.items.length / totalItems : 0;
            const barH = Math.round(pct * (BIN_H - 12));
            const color = bin.color ?? DEFAULT_BIN_COLORS[i % DEFAULT_BIN_COLORS.length];
            const isActive = hoveredBin === i;
            return (
              <g
                key={bin.key}
                onMouseEnter={() => setHoveredBin(i)}
                onMouseLeave={() => setHoveredBin(null)}
                className="cursor-pointer"
              >
                <rect
                  x={x + 2}
                  y={BIN_TOP}
                  width={BIN_W - 4}
                  height={BIN_H}
                  rx={8}
                  fill={isActive ? "var(--fy-soft)" : "var(--fy-muted)"}
                  stroke={isActive ? color : "var(--fy-border)"}
                  strokeWidth={isActive ? 1.5 : 1}
                />
                {barH > 0 ? (
                  <rect
                    x={x + 4}
                    y={BIN_TOP + BIN_H - barH - 2}
                    width={BIN_W - 8}
                    height={barH}
                    rx={6}
                    fill={color}
                    opacity={isActive ? 0.24 : 0.14}
                  />
                ) : null}
                <text
                  x={x + BIN_W / 2}
                  y={LABEL_Y}
                  textAnchor="middle"
                  className="fill-[var(--fy-fg)] text-[11px] font-semibold tabular-nums"
                >
                  {bin.label}
                </text>
                <text
                  x={x + BIN_W / 2}
                  y={LABEL_Y + 14}
                  textAnchor="middle"
                  className="fill-[var(--fy-muted-fg)] text-[10px] tabular-nums"
                >
                  {bin.items.length} ({totalItems > 0 ? Math.round(pct * 100) : 0}%)
                </text>
              </g>
            );
          })}

          {/* Dropping beads */}
          {balls.map((b) => {
            const finalX = b.xs[b.xs.length - 1];
            const finalY = b.ys[b.ys.length - 1];
            const isDim = hoveredBin !== null && hoveredBin !== b.binIndex;
            if (reduce) {
              return (
                <circle
                  key={`${replayKey}-${b.id}`}
                  cx={finalX}
                  cy={finalY}
                  r={ballRadius}
                  fill={b.color}
                  opacity={isDim ? 0.25 : 0.92}
                  onMouseEnter={() => setHoveredBin(b.binIndex)}
                  onMouseLeave={() => setHoveredBin(null)}
                >
                  <title>{`${b.name}: ${b.value}${b.detail ? ` — ${b.detail}` : ""}`}</title>
                </circle>
              );
            }
            return (
              <motion.circle
                key={`${replayKey}-${b.id}`}
                r={ballRadius}
                fill={b.color}
                initial={{ cx: b.xs[0], cy: b.ys[0], opacity: 0 }}
                animate={{
                  cx: b.xs,
                  cy: b.ys,
                  opacity: isDim ? 0.25 : 0.95,
                }}
                transition={{
                  duration: 1.05,
                  delay: b.delay,
                  ease: "easeInOut",
                }}
                onMouseEnter={() => setHoveredBin(b.binIndex)}
                onMouseLeave={() => setHoveredBin(null)}
                className="cursor-pointer"
              >
                <title>{`${b.name}: ${b.value}${b.detail ? ` — ${b.detail}` : ""}`}</title>
              </motion.circle>
            );
          })}
        </svg>

        {/* Live bin detail strip */}
        <div className="mt-3 min-h-[38px] rounded-lg border border-[var(--fy-border)] bg-[var(--fy-muted)]/60 px-3.5 py-2 text-[12.5px]">
          {activeBin ? (
            activeBin.items.length > 0 ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold text-[var(--fy-fg)]">
                  {activeBin.label}
                  {activeBin.sublabel ? ` (${activeBin.sublabel})` : ""}:
                </span>
                <span className="text-[var(--fy-muted-fg)]">
                  {activeBin.items
                    .map((item) => `${item.name} (${item.detail ?? item.value})`)
                    .join(" · ")}
                </span>
              </div>
            ) : (
              <span className="text-[var(--fy-faint)]">No {unit} in band {activeBin.label}.</span>
            )
          ) : (
            <span className="text-[var(--fy-faint)]">
              Hover or focus a bin to see which {unit} landed in that distribution band.
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

export default GaltonBoardChart;
