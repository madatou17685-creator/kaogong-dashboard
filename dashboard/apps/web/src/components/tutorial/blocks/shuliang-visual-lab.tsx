"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Layers,
  Lock,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Scale,
  Shapes,
} from "lucide-react";
import { cn } from "@/lib/cn";
import {
  IndefSolverLab,
  ProbSimulatorLab,
  VennBuilderLab,
} from "@/components/tutorial/blocks/shuliang-visual-lab-extra";

export type ShuliangVisualLabKind =
  | "sl-cross-lever"
  | "sl-travel-sandbox"
  | "sl-perm-models"
  | "sl-geo-models"
  | "sl-indef-solver"
  | "sl-venn-builder"
  | "sl-prob-simulator";

// ============================================================================
// 工具函数：精确最大公约数、阶乘、排列组合、错位重排
// ============================================================================

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x === 0 ? 1 : x;
}

function simplifyRatio(x: number, y: number): [number, number] {
  const sx = Math.round(Math.abs(x) * 10);
  const sy = Math.round(Math.abs(y) * 10);
  if (sx === 0 || sy === 0) return [sx, sy];
  const g = gcd(sx, sy);
  return [sx / g, sy / g];
}

function factorial(n: number): number {
  if (n <= 1) return 1;
  let res = 1;
  for (let i = 2; i <= n; i += 1) res *= i;
  return res;
}

function perm(n: number, m: number): number {
  if (m < 0 || m > n) return 0;
  let res = 1;
  for (let i = 0; i < m; i += 1) res *= n - i;
  return res;
}

function comb(n: number, m: number): number {
  if (m < 0 || m > n) return 0;
  const k = Math.min(m, n - m);
  let res = 1;
  for (let i = 1; i <= k; i += 1) {
    res = (res * (n - k + i)) / i;
  }
  return Math.round(res);
}

const DERANGEMENT_TABLE: readonly number[] = [1, 0, 1, 2, 9, 44, 265];

function fmtNum(val: number, digits = 2): string {
  const rounded = Number(val.toFixed(digits));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(digits).replace(/\.?0+$/, "");
}

// ============================================================================
// 1. 十字交叉与混合比例动态杠杆（sl-cross-lever）
// ============================================================================

type CrossModeId = "solution" | "score" | "profit";

interface CrossPreset {
  label: string;
  a: number;
  b: number;
  r: number;
  total: number;
}

interface CrossModeConfig {
  id: CrossModeId;
  name: string;
  unit: string;
  min: number;
  max: number;
  partALabel: string;
  partBLabel: string;
  denomMeaning: string;
  denomTrap: string;
  totalUnit: string;
  totalMin: number;
  totalMax: number;
  totalStep: number;
  presets: readonly CrossPreset[];
}

const CROSS_MODES: readonly CrossModeConfig[] = [
  {
    id: "solution",
    name: "溶液浓度混合",
    unit: "%",
    min: 0,
    max: 80,
    partALabel: "甲溶液",
    partBLabel: "乙溶液",
    denomMeaning: "溶液质量比（g）",
    denomTrap: "浓度 = 溶质 ÷ 溶液，十字交叉求出的是「溶液总质量」之比，不是溶质比。",
    totalUnit: "g",
    totalMin: 60,
    totalMax: 1200,
    totalStep: 20,
    presets: [
      { label: "20% 与 50% 配 30%（2∶1）", a: 20, b: 50, r: 30, total: 300 },
      { label: "0% 纯水与 10% 盐水配 6%（2∶3）", a: 0, b: 10, r: 6, total: 500 },
      { label: "15% 与 40% 配 25%（3∶2）", a: 15, b: 40, r: 25, total: 250 },
    ],
  },
  {
    id: "score",
    name: "班级平均分",
    unit: "分",
    min: 40,
    max: 100,
    partALabel: "一班 / 男生",
    partBLabel: "二班 / 女生",
    denomMeaning: "人数比（人）",
    denomTrap: "平均分 = 总分 ÷ 人数，十字交叉求出的是「人数」之比，不是总分比。",
    totalUnit: "人",
    totalMin: 20,
    totalMax: 300,
    totalStep: 5,
    presets: [
      { label: "78 分与 84 分合 80 分（2∶1）", a: 78, b: 84, r: 80, total: 60 },
      { label: "52 分与 82 分合 76 分（1∶4）", a: 52, b: 82, r: 76, total: 50 },
      { label: "70 分与 85 分合 79 分（2∶3）", a: 70, b: 85, r: 79, total: 100 },
    ],
  },
  {
    id: "profit",
    name: "商品利润率混合",
    unit: "%",
    min: -30,
    max: 80,
    partALabel: "打折 / B 批",
    partBLabel: "原价 / A 批",
    denomMeaning: "进价成本比（元）",
    denomTrap: "高频易错：利润率 = 利润 ÷ 进价成本，交叉结果是「总成本比」（同进价时才等于销量比），绝非售价比！",
    totalUnit: "元",
    totalMin: 100,
    totalMax: 2000,
    totalStep: 50,
    presets: [
      { label: "-10% 亏与 50% 盈合 30%（1∶2）", a: -10, b: 50, r: 30, total: 600 },
      { label: "10% 与 40% 利润率合 28%（2∶3）", a: 10, b: 40, r: 28, total: 1000 },
      { label: "20% 与 60% 利润率合 36%（3∶2）", a: 20, b: 60, r: 36, total: 500 },
    ],
  },
];

function CrossLeverLab() {
  const [modeId, setModeId] = useState<CrossModeId>("solution");
  const mode = CROSS_MODES.find((m) => m.id === modeId) ?? CROSS_MODES[0]!;
  const [a, setA] = useState(20);
  const [b, setB] = useState(50);
  const [r, setR] = useState(30);
  const [total, setTotal] = useState(300);

  const applyMode = (nextId: CrossModeId) => {
    const cfg = CROSS_MODES.find((m) => m.id === nextId) ?? CROSS_MODES[0]!;
    const p = cfg.presets[0]!;
    setModeId(nextId);
    setA(p.a);
    setB(p.b);
    setR(p.r);
    setTotal(p.total);
  };

  const applyPreset = (p: CrossPreset) => {
    setA(p.a);
    setB(p.b);
    setR(p.r);
    setTotal(p.total);
  };

  // Ensure a and b stay distinct so mixed rate r has a valid open interval
  const handleChangeA = (nextA: number) => {
    let safeA = nextA;
    if (Math.abs(safeA - b) < 2) {
      safeA = b - 2 >= mode.min ? b - 2 : b + 2;
    }
    setA(safeA);
    const lo = Math.min(safeA, b) + 1;
    const hi = Math.max(safeA, b) - 1;
    setR((prev) => Math.min(hi, Math.max(lo, prev)));
  };

  const handleChangeB = (nextB: number) => {
    let safeB = nextB;
    if (Math.abs(safeB - a) < 2) {
      safeB = a + 2 <= mode.max ? a + 2 : a - 2;
    }
    setB(safeB);
    const lo = Math.min(a, safeB) + 1;
    const hi = Math.max(a, safeB) - 1;
    setR((prev) => Math.min(hi, Math.max(lo, prev)));
  };

  const loRate = Math.min(a, b);
  const hiRate = Math.max(a, b);
  const rMin = loRate + 1;
  const rMax = hiRate - 1;
  const safeR = Math.min(rMax, Math.max(rMin, r));

  // Cross differences: A corresponds to |r - b|, B corresponds to |a - r|
  const diffForA = Math.abs(safeR - b);
  const diffForB = Math.abs(a - safeR);
  const [ratioA, ratioB] = simplifyRatio(diffForA, diffForB);
  const ratioSum = ratioA + ratioB;
  const partAAmount = (total * ratioA) / ratioSum;
  const partBAmount = (total * ratioB) / ratioSum;

  // Lever axis mapping（窄区间自动放大局部刻度，防止 0% 与 10% 等预设在左端重叠）
  const fullSpan = Math.max(1, mode.max - mode.min);
  const localSpan = Math.max(1, hiRate - loRate);
  const useZoom = localSpan < fullSpan * 0.35;
  const zoomPad = Math.max(2, Math.ceil(localSpan * 0.25));
  const axisMin = useZoom ? Math.max(mode.min, loRate - zoomPad) : mode.min;
  const axisMax = useZoom ? Math.min(mode.max, hiRate + zoomPad) : mode.max;
  const toLeverX = (val: number) =>
    48 + ((val - axisMin) / Math.max(1, axisMax - axisMin)) * 464;
  const xA = toLeverX(a);
  const xB = toLeverX(b);
  const xR = toLeverX(safeR);

  return (
    <section
      data-visual-lab="sl-cross-lever"
      className="space-y-3 riso-sheet p-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Scale className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 十字交叉与混合比例动态杠杆
          </h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CROSS_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => applyMode(m.id)}
              className={cn(
                "min-h-[36px] rounded-control border px-2.5 py-1 text-xs transition-colors",
                modeId === m.id
                  ? "border-accent bg-accent-soft font-medium text-accent"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {m.name}
            </button>
          ))}
        </div>
      </div>

      {/* Exam Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-2xs text-subtle">真题预设：</span>
        {mode.presets.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => applyPreset(p)}
            className={cn(
              "min-h-[36px] rounded-control border px-2.5 py-1 text-2xs transition-colors",
              a === p.a && b === p.b && safeR === p.r
                ? "border-mark bg-mark-soft font-medium text-mark"
                : "border-line bg-surface-2 text-muted hover:text-ink",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Sliders */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
          <span className="flex justify-between text-muted">
            <span>{mode.partALabel}（a）</span>
            <strong className="font-mono tabular-nums text-accent">
              {a}
              {mode.unit}
            </strong>
          </span>
          <input
            type="range"
            min={mode.min}
            max={mode.max}
            step={1}
            value={a}
            onChange={(e) => handleChangeA(Number(e.target.value))}
            aria-label={`调整 ${mode.partALabel} 指标 a`}
            className="w-full accent-accent"
          />
        </label>

        <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
          <span className="flex justify-between text-muted">
            <span>{mode.partBLabel}（b）</span>
            <strong className="font-mono tabular-nums text-mark">
              {b}
              {mode.unit}
            </strong>
          </span>
          <input
            type="range"
            min={mode.min}
            max={mode.max}
            step={1}
            value={b}
            onChange={(e) => handleChangeB(Number(e.target.value))}
            aria-label={`调整 ${mode.partBLabel} 指标 b`}
            className="w-full accent-accent"
          />
        </label>

        <label className="space-y-1 rounded-control border border-accent/40 bg-accent-soft/25 p-2.5 text-xs">
          <span className="flex justify-between text-muted">
            <span>混合后整体（r）</span>
            <strong className="font-mono tabular-nums text-ink">
              {safeR}
              {mode.unit}
            </strong>
          </span>
          <input
            type="range"
            min={rMin}
            max={rMax}
            step={1}
            value={safeR}
            onChange={(e) => setR(Number(e.target.value))}
            aria-label="调整混合后整体指标 r"
            className="w-full accent-accent"
          />
        </label>
      </div>

      {/* Visual: Cross Diagram + Balance Lever */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* SVG 十字交叉图 */}
        <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
          <p className="mb-1 text-2xs font-medium text-subtle">① 十字交叉作差图（大减小）</p>
          <svg
            viewBox="0 0 360 156"
            className="mx-auto w-full max-w-[360px]"
            role="img"
            aria-label="十字交叉作差示意图"
          >
            {/* Top-left A */}
            <rect
              x="12"
              y="16"
              width="94"
              height="42"
              rx="8"
              fill="var(--surface)"
              stroke="var(--accent)"
              strokeWidth="1.8"
            />
            <text x="59" y="33" textAnchor="middle" fontSize="10" fill="var(--subtle)">
              {mode.partALabel} a
            </text>
            <text
              x="59"
              y="50"
              textAnchor="middle"
              fontSize="14"
              fontWeight="700"
              fill="var(--accent)"
            >
              {a}
              {mode.unit}
            </text>

            {/* Bottom-left B */}
            <rect
              x="12"
              y="98"
              width="94"
              height="42"
              rx="8"
              fill="var(--surface)"
              stroke="var(--mark)"
              strokeWidth="1.8"
            />
            <text x="59" y="115" textAnchor="middle" fontSize="10" fill="var(--subtle)">
              {mode.partBLabel} b
            </text>
            <text
              x="59"
              y="132"
              textAnchor="middle"
              fontSize="14"
              fontWeight="700"
              fill="var(--mark)"
            >
              {b}
              {mode.unit}
            </text>

            {/* Cross lines */}
            <line
              x1="108"
              y1="37"
              x2="246"
              y2="119"
              stroke="var(--accent)"
              strokeWidth="2"
              strokeDasharray="4 3"
            />
            <line
              x1="108"
              y1="119"
              x2="246"
              y2="37"
              stroke="var(--mark)"
              strokeWidth="2"
              strokeDasharray="4 3"
            />

            {/* Center r */}
            <circle
              cx="177"
              cy="78"
              r="26"
              fill="var(--surface)"
              stroke="var(--ink)"
              strokeWidth="2"
            />
            <text x="177" y="73" textAnchor="middle" fontSize="10" fill="var(--subtle)">
              混合 r
            </text>
            <text
              x="177"
              y="89"
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="700"
              fill="var(--ink)"
            >
              {safeR}
              {mode.unit}
            </text>

            {/* Top-right |r - b| -> weight A */}
            <rect
              x="248"
              y="16"
              width="100"
              height="42"
              rx="8"
              fill="var(--accent-soft)"
              stroke="var(--accent)"
              strokeWidth="1.6"
            />
            <text x="298" y="32" textAnchor="middle" fontSize="10" fill="var(--muted)">
              |r − b| = {diffForA}
            </text>
            <text
              x="298"
              y="50"
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="700"
              fill="var(--accent)"
            >
              对应 {ratioA} 份
            </text>

            {/* Bottom-right |a - r| -> weight B */}
            <rect
              x="248"
              y="98"
              width="100"
              height="42"
              rx="8"
              fill="var(--mark-soft)"
              stroke="var(--mark)"
              strokeWidth="1.6"
            />
            <text x="298" y="114" textAnchor="middle" fontSize="10" fill="var(--muted)">
              |a − r| = {diffForB}
            </text>
            <text
              x="298"
              y="132"
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="700"
              fill="var(--mark)"
            >
              对应 {ratioB} 份
            </text>

            {/* Ratio divider */}
            <text
              x="298"
              y="82"
              textAnchor="middle"
              fontSize="12"
              fontWeight="700"
              fill="var(--ink)"
            >
              ∶ 最简 {ratioA} ∶ {ratioB}
            </text>
          </svg>
        </div>

        {/* SVG 动态支点杠杆 */}
        <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
          <p className="mb-1 text-2xs font-medium text-subtle">
            ② 动态支点杠杆（距支点越近，对应量越大）
          </p>
          <svg
            viewBox="0 0 560 156"
            className="mx-auto w-full max-w-[560px]"
            role="img"
            aria-label="混合比例动态支点杠杆"
          >
            {/* Axis rail */}
            <line
              x1="48"
              y1="82"
              x2="512"
              y2="82"
              stroke="var(--line)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {/* Active lever bar */}
            <line
              x1={xA}
              y1="82"
              x2={xB}
              y2="82"
              stroke="var(--ink)"
              strokeWidth="4.5"
              strokeLinecap="round"
            />

            {/* Arm A label (auto-staggered if arms are narrow) */}
            <line
              x1={xA}
              y1="56"
              x2={xR}
              y2="56"
              stroke="var(--accent)"
              strokeWidth="1.6"
            />
            <text
              x={(xA + xR) / 2}
              y={Math.abs(xA - xR) < 58 ? "44" : "49"}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="700"
              fill="var(--accent)"
            >
              力臂₁ = {diffForB}
            </text>

            {/* Arm B label */}
            <line
              x1={xR}
              y1="56"
              x2={xB}
              y2="56"
              stroke="var(--mark)"
              strokeWidth="1.6"
            />
            <text
              x={(xR + xB) / 2}
              y={Math.abs(xB - xR) < 58 && Math.abs(xA - xR) < 58 ? "68" : "49"}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="700"
              fill="var(--mark)"
            >
              力臂₂ = {diffForA}
            </text>

            {/* Point A */}
            <circle
              cx={xA}
              cy="82"
              r={Math.min(14, 6 + (ratioA / ratioSum) * 10)}
              fill="var(--accent)"
              stroke="var(--surface)"
              strokeWidth="2"
            />
            <text
              x={xA}
              y="112"
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="700"
              fill="var(--accent)"
            >
              a={a}
              {mode.unit}
            </text>
            <text x={xA} y="128" textAnchor="middle" fontSize="10.5" fill="var(--muted)">
              量A = {ratioA}份
            </text>

            {/* Point B */}
            <circle
              cx={xB}
              cy="82"
              r={Math.min(14, 6 + (ratioB / ratioSum) * 10)}
              fill="var(--mark)"
              stroke="var(--surface)"
              strokeWidth="2"
            />
            <text
              x={xB}
              y="112"
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="700"
              fill="var(--mark)"
            >
              b={b}
              {mode.unit}
            </text>
            <text x={xB} y="128" textAnchor="middle" fontSize="10.5" fill="var(--muted)">
              量B = {ratioB}份
            </text>

            {/* Fulcrum R */}
            <polygon
              points={`${xR},88 ${xR - 9},104 ${xR + 9},104`}
              fill="var(--warning)"
            />
            <circle
              cx={xR}
              cy="82"
              r="5.5"
              fill="var(--warning)"
              stroke="var(--surface)"
              strokeWidth="1.5"
            />
            <text
              x={xR}
              y="28"
              textAnchor="middle"
              fontSize="12.5"
              fontWeight="700"
              fill="var(--ink)"
            >
              支点 r = {safeR}
              {mode.unit}
            </text>
            <text
              x="280"
              y="148"
              textAnchor="middle"
              fontSize="10.5"
              fill="var(--subtle)"
            >
              力矩平衡校验：{ratioA} × {diffForB} = {ratioA * diffForB} ＝ {ratioB} × {diffForA} ={" "}
              {ratioB * diffForA}
            </text>
          </svg>
        </div>
      </div>

      {/* Denominator meaning + Reverse Solve */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="space-y-1.5 rounded-control border border-warning/40 bg-warning-soft/45 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="font-semibold text-ink">
              交叉最简比 ={" "}
              <span className="font-mono tabular-nums text-accent">
                {ratioA} ∶ {ratioB}
              </span>
            </span>
            <span className="rounded border border-warning/50 bg-surface px-1.5 py-0.5 text-2xs font-semibold text-warning">
              分母含义：{mode.denomMeaning}
            </span>
          </div>
          <p className="leading-5 text-muted">{mode.denomTrap}</p>
        </div>

        <div className="space-y-2 rounded-control border border-line bg-surface-2/50 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-ink">反向求解：已知总量求各部分</span>
            <span className="font-mono tabular-nums text-accent">
              总量 = {total} {mode.totalUnit}
            </span>
          </div>
          <input
            type="range"
            min={mode.totalMin}
            max={mode.totalMax}
            step={mode.totalStep}
            value={total}
            onChange={(e) => setTotal(Number(e.target.value))}
            aria-label="调整混合总量"
            className="w-full accent-accent"
          />
          <div className="grid grid-cols-3 gap-2 text-center font-mono text-2xs tabular-nums">
            <div className="rounded border border-line bg-surface px-2 py-1.5">
              <div className="text-subtle">总份数</div>
              <div className="font-bold text-ink">{ratioSum} 份</div>
            </div>
            <div className="rounded border border-accent/35 bg-accent-soft/30 px-2 py-1.5">
              <div className="text-subtle">{mode.partALabel}</div>
              <div className="font-bold text-accent">
                {fmtNum(partAAmount, 1)} {mode.totalUnit}
              </div>
            </div>
            <div className="rounded border border-mark/35 bg-mark-soft/30 px-2 py-1.5">
              <div className="text-subtle">{mode.partBLabel}</div>
              <div className="font-bold text-mark">
                {fmtNum(partBAmount, 1)} {mode.totalUnit}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ============================================================================
// 2. 行程相遇追及与环形套圈动态沙盒（sl-travel-sandbox）
// ============================================================================

type TravelMode = "meet" | "chase" | "shuttle" | "ring" | "boat" | "clock";
type RingDir = "opposite" | "same";

function pingPongPos(distance: number, trackLen: number): { pos: number; goingRight: boolean } {
  if (trackLen <= 0) return { pos: 0, goingRight: true };
  const period = 2 * trackLen;
  const mod = ((distance % period) + period) % period;
  if (mod <= trackLen) {
    return { pos: mod, goingRight: true };
  }
  return { pos: period - mod, goingRight: false };
}

function TravelSandboxLab() {
  const [mode, setMode] = useState<TravelMode>("meet");
  const [ringDir, setRingDir] = useState<RingDir>("opposite");
  const [dist, setDist] = useState(400); // S or C (m)
  const [v1, setV1] = useState(12); // m/s
  const [v2, setV2] = useState(8); // m/s
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);

  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);

  const safeV1 = mode === "chase" ? Math.max(v1, v2 + 2) : v1;
  const safeV2 = v2;
  const speedSum = safeV1 + safeV2;
  const speedDiff = Math.abs(safeV1 - safeV2);

  // Max simulation time & milestone encounter times
  const { maxT, milestones, formulaTitle, formulaText, encounterCount } = useMemo(() => {
    if (mode === "meet") {
      const tMeet = dist / speedSum;
      return {
        maxT: Number((tMeet * 1.15).toFixed(2)),
        milestones: [{ n: 1, label: "相遇时刻", time: tMeet }],
        formulaTitle: "直线相向相遇",
        formulaText: `t = S ÷ (v₁ + v₂) = ${dist} ÷ (${safeV1} + ${safeV2}) = ${fmtNum(tMeet, 2)} s`,
        encounterCount: t >= tMeet - 1e-6 ? 1 : 0,
      };
    }
    if (mode === "chase") {
      const tChase = dist / Math.max(1, safeV1 - safeV2);
      return {
        maxT: Number((tChase * 1.15).toFixed(2)),
        milestones: [{ n: 1, label: "追上时刻", time: tChase }],
        formulaTitle: "直线同向追及",
        formulaText: `t = S₀ ÷ (v₁ − v₂) = ${dist} ÷ (${safeV1} − ${safeV2}) = ${fmtNum(tChase, 2)} s`,
        encounterCount: t >= tChase - 1e-6 ? 1 : 0,
      };
    }
    if (mode === "shuttle") {
      const t1 = dist / speedSum;
      const t2 = (3 * dist) / speedSum;
      const t3 = (5 * dist) / speedSum;
      const totalDist = speedSum * t;
      const count = totalDist + 1e-6 < dist ? 0 : Math.floor((totalDist / dist + 1) / 2);
      return {
        maxT: Number((t3 * 1.06).toFixed(2)),
        milestones: [
          { n: 1, label: "第1次相遇", time: t1 },
          { n: 2, label: "第2次相遇", time: t2 },
          { n: 3, label: "第3次相遇", time: t3 },
        ],
        formulaTitle: "两端出发第 n 次迎面相遇",
        formulaText: `S₁ + S₂ = (2n − 1)S ⇒ tₙ = (2n − 1)S ÷ (v₁ + v₂)（第 1/2/3 次：${fmtNum(t1, 1)} / ${fmtNum(t2, 1)} / ${fmtNum(t3, 1)} s）`,
        encounterCount: count,
      };
    }
    if (mode === "boat") {
      const vBoat = Math.max(v1, v2 + 2);
      const vWater = v2;
      const vDown = vBoat + vWater;
      const vUp = Math.max(1, vBoat - vWater);
      const tDown = dist / vDown;
      const tUp = dist / vUp;
      return {
        maxT: Number((tUp * 1.05).toFixed(2)),
        milestones: [
          { n: 1, label: "顺水到达", time: tDown },
          { n: 2, label: "逆水到达", time: tUp },
        ],
        formulaTitle: "流水行船（顺水 / 逆水对比）",
        formulaText: `v顺 = ${vBoat}+${vWater} = ${vDown} m/s（用时 ${fmtNum(tDown, 1)} s）；v逆 = ${vBoat}−${vWater} = ${vUp} m/s（用时 ${fmtNum(tUp, 1)} s）`,
        encounterCount: t >= tDown - 1e-6 ? (t >= tUp - 1e-6 ? 2 : 1) : 0,
      };
    }
    if (mode === "clock") {
      // Simulate 0..60 minutes starting at H=3 o'clock (hour starts at 90°)
      const tOverlap = 90 / 5.5; // ~16.36 min
      const tRight = 180 / 5.5; // ~32.73 min (second right angle)
      const tOpp = 270 / 5.5; // ~49.09 min (180° opposite)
      return {
        maxT: 60,
        milestones: [
          { n: 1, label: "重合(0°)", time: tOverlap },
          { n: 2, label: "垂直(90°)", time: tRight },
          { n: 3, label: "成直线(180°)", time: tOpp },
        ],
        formulaTitle: "钟表追及模型（3 点整出发）",
        formulaText: `分针 6°/分、时针 0.5°/分 ⇒ 追及速度差 Δv = 5.5°/分；当前夹角 θ = |90° − 5.5°×${fmtNum(t, 1)}| = ${fmtNum(Math.min(Math.abs(90 - 5.5 * t), 360 - Math.abs(90 - 5.5 * t)), 1)}°`,
        encounterCount: t >= tOverlap - 0.1 ? 1 : 0,
      };
    }
    // Ring mode
    const denom = ringDir === "opposite" ? speedSum : Math.max(1, speedDiff);
    const tUnit = dist / denom;
    const count =
      ringDir === "same" && speedDiff === 0
        ? 0
        : Math.floor((t * denom + 1e-6) / dist);
    return {
      maxT: Number((tUnit * 3.15).toFixed(2)),
      milestones:
        ringDir === "same" && speedDiff === 0
          ? []
          : [
              { n: 1, label: ringDir === "opposite" ? "第1次相遇" : "第1次套圈", time: tUnit },
              { n: 2, label: ringDir === "opposite" ? "第2次相遇" : "第2次套圈", time: 2 * tUnit },
              { n: 3, label: ringDir === "opposite" ? "第3次相遇" : "第3次套圈", time: 3 * tUnit },
            ],
      formulaTitle: ringDir === "opposite" ? "环形背向相遇" : "环形同向追及（套圈）",
      formulaText:
        ringDir === "opposite"
          ? `tₙ = nC ÷ (v₁ + v₂) = n × ${dist} ÷ ${speedSum}（每 ${fmtNum(tUnit, 2)} s 相遇 1 次）`
          : speedDiff === 0
            ? "甲乙速度相等（v₁ = v₂），永远保持同步，无法套圈。"
            : `tₙ = nC ÷ |v₁ − v₂| = n × ${dist} ÷ ${speedDiff}（每 ${fmtNum(tUnit, 2)} s 套圈 1 次）`,
      encounterCount: count,
    };
  }, [mode, ringDir, dist, v1, v2, safeV1, safeV2, speedSum, speedDiff, t]);

  // Clamp t if maxT shrinks
  const safeT = Math.min(t, maxT);

  // Playback animation via requestAnimationFrame
  useEffect(() => {
    if (!playing) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
      return;
    }

    const simSpeed = maxT / 8; // Full run takes ~8 seconds
    const tick = (now: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const dtSec = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;

      setT((prev) => {
        const next = prev + dtSec * simSpeed;
        if (next >= maxT) {
          setPlaying(false);
          return maxT;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
    };
  }, [playing, maxT]);

  const switchMode = (nextMode: TravelMode) => {
    setPlaying(false);
    setMode(nextMode);
    setT(0);
    if (nextMode === "chase" && v1 <= v2) {
      setV1(v2 + 4);
    }
  };

  const s1 = safeV1 * safeT;
  const s2 = safeV2 * safeT;

  // Positions on SVG
  const trackLeft = 48;
  const trackRight = 512;
  const trackWidth = trackRight - trackLeft;

  let linearPosA = 0;
  let linearPosB = 0;
  let linearMaxDist = dist;

  if (mode === "meet") {
    linearPosA = Math.min(dist, s1);
    linearPosB = Math.max(0, dist - s2);
    linearMaxDist = dist;
  } else if (mode === "chase") {
    const chaseDist = safeV1 * (dist / Math.max(1, safeV1 - safeV2));
    linearMaxDist = Math.max(dist * 1.4, chaseDist * 1.12);
    linearPosA = Math.min(linearMaxDist, s1);
    linearPosB = Math.min(linearMaxDist, dist + s2);
  } else if (mode === "shuttle") {
    linearPosA = pingPongPos(s1, dist).pos;
    linearPosB = dist - pingPongPos(s2, dist).pos;
    linearMaxDist = dist;
  }

  const toTrackX = (pos: number) => trackLeft + (pos / Math.max(1, linearMaxDist)) * trackWidth;

  // Ring coordinates (angle 0 = top 12 o'clock, clockwise positive)
  const ringCx = 280;
  const ringCy = 92;
  const ringR = 64;
  const angleA = (s1 / Math.max(1, dist)) * 2 * Math.PI - Math.PI / 2;
  const angleB =
    ringDir === "opposite"
      ? -(s2 / Math.max(1, dist)) * 2 * Math.PI - Math.PI / 2
      : (s2 / Math.max(1, dist)) * 2 * Math.PI - Math.PI / 2;
  const ringAx = ringCx + ringR * Math.cos(angleA);
  const ringAy = ringCy + ringR * Math.sin(angleA);
  const ringBx = ringCx + ringR * Math.cos(angleB);
  const ringBy = ringCy + ringR * Math.sin(angleB);
  const ringNearMeet = Math.hypot(ringAx - ringBx, ringAy - ringBy) < 11 && safeT > 0.05;

  return (
    <section
      data-visual-lab="sl-travel-sandbox"
      className="space-y-3 riso-sheet p-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Navigation className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 行程相遇追及与环形套圈动态沙盒
          </h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["meet", "直线相遇"],
              ["chase", "直线追及"],
              ["shuttle", "多次折返"],
              ["ring", "环形跑道"],
              ["boat", "流水行船"],
              ["clock", "钟表夹角"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => switchMode(id)}
              className={cn(
                "min-h-[36px] rounded-control border px-2.5 py-1 text-xs transition-colors",
                mode === id
                  ? "border-accent bg-accent-soft font-medium text-accent"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Ring sub-mode */}
      {mode === "ring" ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-subtle">环形出发方向：</span>
          {(
            [
              ["opposite", "背向出发（迎面相遇：路程和 = nC）"],
              ["same", "同向出发（套圈追及：路程差 = nC）"],
            ] as const
          ).map(([dir, label]) => (
            <button
              key={dir}
              type="button"
              onClick={() => {
                setPlaying(false);
                setRingDir(dir);
                setT(0);
              }}
              className={cn(
                "min-h-[36px] rounded-control border px-2.5 py-1 text-2xs transition-colors",
                ringDir === dir
                  ? "border-mark bg-mark-soft font-medium text-mark"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {/* Parameter Sliders */}
      {mode !== "clock" ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
            <span className="flex justify-between text-muted">
              <span>
                {mode === "ring"
                  ? "跑道周长 C"
                  : mode === "chase"
                    ? "初始相距 S₀"
                    : mode === "boat"
                      ? "航道单程 S"
                      : "两地全程 S"}
              </span>
              <strong className="font-mono tabular-nums text-ink">{dist} m</strong>
            </span>
            <input
              type="range"
              min={200}
              max={800}
              step={50}
              value={dist}
              onChange={(e) => {
                setDist(Number(e.target.value));
                setT(0);
                setPlaying(false);
              }}
              aria-label="调整距离或周长"
              className="w-full accent-accent"
            />
          </label>

          <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
            <span className="flex justify-between text-muted">
              <span>{mode === "boat" ? "静水船速 v船" : "甲速 v₁"}</span>
              <strong className="font-mono tabular-nums text-accent">
                {mode === "boat" ? Math.max(v1, v2 + 2) : safeV1} m/s
              </strong>
            </span>
            <input
              type="range"
              min={mode === "chase" || mode === "boat" ? Math.min(20, safeV2 + 2) : 2}
              max={24}
              step={1}
              value={mode === "boat" ? Math.max(v1, v2 + 2) : safeV1}
              onChange={(e) => {
                setV1(Number(e.target.value));
                setT(0);
                setPlaying(false);
              }}
              aria-label="调整甲速度 v1"
              className="w-full accent-accent"
            />
          </label>

          <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
            <span className="flex justify-between text-muted">
              <span>{mode === "boat" ? "水流速度 v水" : "乙速 v₂"}</span>
              <strong className="font-mono tabular-nums text-mark">{safeV2} m/s</strong>
            </span>
            <input
              type="range"
              min={mode === "boat" ? 1 : 2}
              max={mode === "chase" || mode === "boat" ? Math.max(2, safeV1 - 2) : 20}
              step={1}
              value={safeV2}
              onChange={(e) => {
                setV2(Number(e.target.value));
                setT(0);
                setPlaying(false);
              }}
              aria-label="调整乙速度 v2"
              className="w-full accent-accent"
            />
          </label>
        </div>
      ) : null}

      {/* Live SVG Track */}
      <div className="overflow-x-auto rounded-control border border-line bg-surface-2/40 p-2">
        {mode === "clock" ? (
          (() => {
            const minAngle = ((safeT * 6 - 90) * Math.PI) / 180;
            const hrAngle = ((90 + safeT * 0.5 - 90) * Math.PI) / 180;
            const rawDiff = Math.abs(90 + safeT * 0.5 - safeT * 6);
            const theta = Math.min(rawDiff, 360 - rawDiff);
            return (
              <svg
                viewBox="0 0 560 184"
                className="mx-auto w-full max-w-[560px]"
                role="img"
                aria-label="钟表追及动态表盘"
              >
                <circle cx="170" cy="92" r="72" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="2.5" />
                {Array.from({ length: 12 }, (_, idx) => {
                  const a = ((idx * 30 - 90) * Math.PI) / 180;
                  return (
                    <g key={idx}>
                      <line
                        x1={170 + 62 * Math.cos(a)}
                        y1={92 + 62 * Math.sin(a)}
                        x2={170 + 70 * Math.cos(a)}
                        y2={92 + 70 * Math.sin(a)}
                        stroke="var(--subtle)"
                        strokeWidth={idx % 3 === 0 ? "2.2" : "1.2"}
                      />
                    </g>
                  );
                })}
                <text x="170" y="34" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--muted)">12</text>
                <text x="228" y="96" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--muted)">3</text>
                <text x="170" y="156" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--muted)">6</text>
                <text x="112" y="96" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--muted)">9</text>
                {/* Hour hand */}
                <line
                  x1="170"
                  y1="92"
                  x2={170 + 40 * Math.cos(hrAngle)}
                  y2={92 + 40 * Math.sin(hrAngle)}
                  stroke="var(--mark)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                {/* Minute hand */}
                <line
                  x1="170"
                  y1="92"
                  x2={170 + 56 * Math.cos(minAngle)}
                  y2={92 + 56 * Math.sin(minAngle)}
                  stroke="var(--accent)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="170" cy="92" r="4.5" fill="var(--ink)" />
                <text x="395" y="54" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--ink)">
                  当前时刻：3 点 {fmtNum(safeT, 1)} 分
                </text>
                <text x="395" y="84" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--accent)">
                  分针已转：{fmtNum(safeT * 6, 1)}°（6°/分）
                </text>
                <text x="395" y="108" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--mark)">
                  时针位置：{fmtNum(90 + safeT * 0.5, 1)}°（0.5°/分）
                </text>
                <text x="395" y="138" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--warning)">
                  实时夹角 θ = {fmtNum(theta, 1)}°
                </text>
              </svg>
            );
          })()
        ) : mode === "boat" ? (
          (() => {
            const vBoat = Math.max(v1, v2 + 2);
            const vDown = vBoat + safeV2;
            const vUp = Math.max(1, vBoat - safeV2);
            const pDown = Math.min(dist, vDown * safeT);
            const pUp = Math.min(dist, vUp * safeT);
            const toX = (pos: number) => trackLeft + (pos / Math.max(1, dist)) * trackWidth;
            return (
              <svg
                viewBox="0 0 560 156"
                className="mx-auto w-full max-w-[560px]"
                role="img"
                aria-label="流水行船顺水逆水对比图"
              >
                <text x="280" y="24" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--accent)">
                  水流方向 →→→（v水 = {safeV2} m/s）
                </text>
                <line x1={trackLeft} y1="62" x2={trackRight} y2="62" stroke="var(--line-strong)" strokeWidth="2.5" />
                <line x1={trackLeft} y1="62" x2={toX(pDown)} y2="62" stroke="var(--accent)" strokeWidth="4.5" strokeLinecap="round" />
                <circle cx={toX(pDown)} cy="62" r="9" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
                <text x={toX(pDown)} y="66" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--accent-ink)">顺</text>
                <text x={trackLeft} y="48" fontSize="10.5" fill="var(--accent)">
                  顺水 v船+v水 = {vDown} m/s（已走 {fmtNum(pDown, 0)} m）
                </text>

                <line x1={trackLeft} y1="110" x2={trackRight} y2="110" stroke="var(--line-strong)" strokeWidth="2.5" />
                <line x1={trackRight} y1="110" x2={toX(dist - pUp)} y2="110" stroke="var(--mark)" strokeWidth="4.5" strokeLinecap="round" />
                <circle cx={toX(dist - pUp)} cy="110" r="9" fill="var(--mark)" stroke="var(--surface)" strokeWidth="2" />
                <text x={toX(dist - pUp)} y="114" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--mark-ink)">逆</text>
                <text x={trackRight} y="96" textAnchor="end" fontSize="10.5" fill="var(--mark)">
                  逆水 v船−v水 = {vUp} m/s（已走 {fmtNum(pUp, 0)} m）
                </text>
                <text x="280" y="142" textAnchor="middle" fontSize="11" fill="var(--muted)">
                  口诀：v船 = (v顺 + v逆) ÷ 2，v水 = (v顺 − v逆) ÷ 2；漂流瓶只靠水流走
                </text>
              </svg>
            );
          })()
        ) : mode !== "ring" ? (
          <svg
            viewBox="0 0 560 156"
            className="mx-auto w-full max-w-[560px]"
            role="img"
            aria-label="直线行程动态轨道图"
          >
            {/* Track baseline */}
            <line
              x1={trackLeft}
              y1="84"
              x2={trackRight}
              y2="84"
              stroke="var(--line-strong)"
              strokeWidth="3"
              strokeLinecap="round"
            />
            {/* Start/End vertical posts */}
            <line x1={trackLeft} y1="70" x2={trackLeft} y2="98" stroke="var(--ink)" strokeWidth="2.5" />
            <line x1={trackRight} y1="70" x2={trackRight} y2="98" stroke="var(--ink)" strokeWidth="2.5" />
            <text x={trackLeft} y="114" textAnchor="middle" fontSize="11" fill="var(--subtle)">
              0 m (A端)
            </text>
            <text x={trackRight} y="114" textAnchor="middle" fontSize="11" fill="var(--subtle)">
              {fmtNum(linearMaxDist, 0)} m {mode === "chase" ? "" : "(B端)"}
            </text>

            {/* Chase initial marker S0 */}
            {mode === "chase" ? (
              <g>
                <line
                  x1={toTrackX(dist)}
                  y1="74"
                  x2={toTrackX(dist)}
                  y2="94"
                  stroke="var(--mark)"
                  strokeWidth="1.5"
                  strokeDasharray="3 2"
                />
                <text
                  x={toTrackX(dist)}
                  y="114"
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--mark)"
                >
                  乙起点 S₀={dist}m
                </text>
              </g>
            ) : null}

            {/* Encounter pins */}
            {milestones.map((ms) => {
              const pA =
                mode === "shuttle"
                  ? pingPongPos(safeV1 * ms.time, dist).pos
                  : safeV1 * ms.time;
              const mx = toTrackX(pA);
              const reached = safeT >= ms.time - 0.05;
              return (
                <g key={ms.n}>
                  <line
                    x1={mx}
                    y1="38"
                    x2={mx}
                    y2="84"
                    stroke={reached ? "var(--warning)" : "var(--line)"}
                    strokeWidth={reached ? "2" : "1.2"}
                    strokeDasharray="3 2"
                  />
                  <circle
                    cx={mx}
                    cy="32"
                    r="10"
                    fill={reached ? "var(--warning)" : "var(--surface)"}
                    stroke="var(--warning)"
                    strokeWidth="1.5"
                  />
                  <text
                    x={mx}
                    y="36"
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill={reached ? "var(--accent-ink)" : "var(--warning)"}
                  >
                    {ms.n}
                  </text>
                </g>
              );
            })}

            {/* Travelled segments for simple meet / chase */}
            {mode === "meet" ? (
              <>
                <line
                  x1={trackLeft}
                  y1="78"
                  x2={toTrackX(linearPosA)}
                  y2="78"
                  stroke="var(--accent)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                <line
                  x1={trackRight}
                  y1="90"
                  x2={toTrackX(linearPosB)}
                  y2="90"
                  stroke="var(--mark)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              </>
            ) : null}

            {/* Dot A (甲) */}
            <circle
              cx={toTrackX(linearPosA)}
              cy="76"
              r="9"
              fill="var(--accent)"
              stroke="var(--surface)"
              strokeWidth="2"
            />
            <text
              x={toTrackX(linearPosA)}
              y="80"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="var(--accent-ink)"
            >
              甲
            </text>

            {/* Dot B (乙) */}
            <circle
              cx={toTrackX(linearPosB)}
              cy="92"
              r="9"
              fill="var(--mark)"
              stroke="var(--surface)"
              strokeWidth="2"
            />
            <text
              x={toTrackX(linearPosB)}
              y="96"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="var(--mark-ink)"
            >
              乙
            </text>

            {/* Footer distance note */}
            <text x="280" y="142" textAnchor="middle" fontSize="11" fill="var(--muted)">
              当前 t = {fmtNum(safeT, 2)} s ｜ 甲走 S₁ = {fmtNum(s1, 1)} m ｜ 乙走 S₂ ={" "}
              {fmtNum(s2, 1)} m
            </text>
          </svg>
        ) : (
          <svg
            viewBox="0 0 560 184"
            className="mx-auto w-full max-w-[560px]"
            role="img"
            aria-label="环形跑道相遇与套圈动态图"
          >
            {/* Circular track */}
            <circle
              cx={ringCx}
              cy={ringCy}
              r={ringR}
              fill="none"
              stroke="var(--line-strong)"
              strokeWidth="6"
            />
            <circle
              cx={ringCx}
              cy={ringCy}
              r={ringR}
              fill="none"
              stroke="var(--surface)"
              strokeWidth="1.5"
              strokeDasharray="6 6"
            />

            {/* Start line at 12 o'clock */}
            <line
              x1={ringCx}
              y1={ringCy - ringR - 10}
              x2={ringCx}
              y2={ringCy - ringR + 10}
              stroke="var(--warning)"
              strokeWidth="3"
            />
            <text
              x={ringCx}
              y={ringCy - ringR - 14}
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="700"
              fill="var(--warning)"
            >
              共同起点 (0 m)
            </text>

            {/* Center label */}
            <text
              x={ringCx}
              y={ringCy - 6}
              textAnchor="middle"
              fontSize="12"
              fontWeight="700"
              fill="var(--ink)"
            >
              周长 C = {dist} m
            </text>
            <text x={ringCx} y={ringCy + 12} textAnchor="middle" fontSize="10.5" fill="var(--muted)">
              {ringDir === "opposite" ? "甲顺时针 ↻  乙逆时针 ↺" : "甲乙同向顺时针 ↻"}
            </text>

            {/* Meet flash */}
            {ringNearMeet ? (
              <circle
                cx={(ringAx + ringBx) / 2}
                cy={(ringAy + ringBy) / 2}
                r="16"
                fill="var(--warning-soft)"
                stroke="var(--warning)"
                strokeWidth="2"
              />
            ) : null}

            {/* Dot A */}
            <circle
              cx={ringAx}
              cy={ringAy}
              r="10"
              fill="var(--accent)"
              stroke="var(--surface)"
              strokeWidth="2"
            />
            <text
              x={ringAx}
              y={ringAy + 3.5}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="var(--accent-ink)"
            >
              甲
            </text>

            {/* Dot B */}
            <circle
              cx={ringBx}
              cy={ringBy}
              r="10"
              fill="var(--mark)"
              stroke="var(--surface)"
              strokeWidth="2"
            />
            <text
              x={ringBx}
              y={ringBy + 3.5}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="var(--mark-ink)"
            >
              乙
            </text>

            {/* Side info cards inside SVG */}
            <text x="64" y="84" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--accent)">
              甲已跑 {fmtNum(s1 / dist, 2)} 圈
            </text>
            <text x="64" y="102" textAnchor="middle" fontSize="10.5" fill="var(--muted)">
              S₁ = {fmtNum(s1, 1)} m
            </text>
            <text x="496" y="84" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--mark)">
              乙已跑 {fmtNum(s2 / dist, 2)} 圈
            </text>
            <text x="496" y="102" textAnchor="middle" fontSize="10.5" fill="var(--muted)">
              S₂ = {fmtNum(s2, 1)} m
            </text>
          </svg>
        )}
      </div>

      {/* Time scrubber + Play/Pause + Milestone jump buttons */}
      <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (!playing && safeT >= maxT - 0.01) setT(0);
                setPlaying((p) => !p);
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-control bg-accent px-3 py-1.5 text-xs font-medium text-accent-ink hover:bg-accent-strong"
            >
              {playing ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
              {playing ? "暂停" : "播放动画"}
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setT(0);
              }}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-muted hover:text-ink"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              重置
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {milestones.map((ms) => (
              <button
                key={ms.n}
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setT(ms.time);
                }}
                className="min-h-[36px] rounded-control border border-mark/40 bg-mark-soft/45 px-2.5 py-1 font-mono text-2xs font-medium tabular-nums text-mark hover:bg-mark-soft"
              >
                跳至{ms.label} ({fmtNum(ms.time, 1)}s)
              </button>
            ))}
          </div>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="flex justify-between text-muted">
            <span>拖动时间轴 t</span>
            <strong className="font-mono tabular-nums text-ink">
              {fmtNum(safeT, 2)} s / {fmtNum(maxT, 1)} s
            </strong>
          </span>
          <input
            type="range"
            min={0}
            max={maxT}
            step={0.05}
            value={safeT}
            onChange={(e) => {
              setPlaying(false);
              setT(Number(e.target.value));
            }}
            aria-label="拖动时间轴 t"
            className="w-full accent-accent"
          />
        </label>
      </div>

      {/* Live Telemetry & Formula Readout */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
          <p className="text-2xs text-subtle">甲路程 S₁</p>
          <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-accent">
            {fmtNum(s1, 1)} m
          </p>
        </div>
        <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
          <p className="text-2xs text-subtle">乙路程 S₂</p>
          <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-mark">
            {fmtNum(s2, 1)} m
          </p>
        </div>
        <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
          <p className="text-2xs text-subtle">
            {mode === "chase" || (mode === "ring" && ringDir === "same")
              ? "路程差 |S₁ − S₂|"
              : "路程和 S₁ + S₂"}
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-ink">
            {mode === "chase" || (mode === "ring" && ringDir === "same")
              ? `${fmtNum(Math.abs(s1 - s2), 1)} m`
              : `${fmtNum(s1 + s2, 1)} m`}
          </p>
        </div>
        <div className="rounded-control border border-warning/40 bg-warning-soft/35 p-2.5">
          <p className="text-2xs text-subtle">
            {mode === "chase"
              ? "追上状态"
              : mode === "ring" && ringDir === "same"
                ? "已套圈次数 n"
                : "已相遇次数 n"}
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-warning">
            {mode === "chase"
              ? encounterCount > 0
                ? "已追上 ✓"
                : `还差 ${fmtNum(Math.max(0, dist - (s1 - s2)), 1)} m`
              : `${encounterCount} 次`}
          </p>
        </div>
      </div>

      <div className="rounded-control border border-line bg-surface-2/50 px-3 py-2 text-xs leading-5">
        <span className="font-semibold text-ink">{formulaTitle}公式：</span>
        <span className="font-mono tabular-nums text-muted">{formulaText}</span>
      </div>
    </section>
  );
}

// ============================================================================
// 3. 排列组合四大核心模型演示器（sl-perm-models）
// ============================================================================

type PermTab = "bundle" | "gap" | "divider" | "derange";
type DividerSub = "standard" | "zero" | "atleast";

function PermModelsLab() {
  const [tab, setTab] = useState<PermTab>("bundle");

  // Bundle state
  const [bundleN, setBundleN] = useState(5);
  const [bundleM, setBundleM] = useState(2);

  // Gap state
  const [gapN, setGapN] = useState(4);
  const [gapM, setGapM] = useState(2);
  const [gapIdentical, setGapIdentical] = useState(false);

  // Divider state
  const [divSub, setDivSub] = useState<DividerSub>("standard");
  const [divN, setDivN] = useState(8);
  const [divM, setDivM] = useState(3);
  const [divK, setDivK] = useState(2);

  // Derangement & Ring state
  const [derN, setDerN] = useState(4);

  // Safe values
  const safeBundleM = Math.min(bundleM, bundleN - 1);
  const bundleUnits = bundleN - safeBundleM + 1;
  const bundleOuter = factorial(bundleUnits);
  const bundleInner = factorial(safeBundleM);
  const bundleTotal = bundleOuter * bundleInner;

  const gapSlots = gapN + 1;
  const safeGapM = Math.min(gapM, gapSlots);
  const gapOuter = factorial(gapN);
  const gapInsert = gapIdentical ? comb(gapSlots, safeGapM) : perm(gapSlots, safeGapM);
  const gapTotal = gapOuter * gapInsert;

  // Divider effective n'
  const minDivN = divSub === "atleast" ? divM * divK : divSub === "standard" ? divM : 1;
  const safeDivN = Math.max(divN, minDivN);
  const divEffectiveN =
    divSub === "standard"
      ? safeDivN
      : divSub === "zero"
        ? safeDivN + divM
        : safeDivN - divM * (divK - 1);
  const divAns = comb(divEffectiveN - 1, divM - 1);

  // Build visual divider slots for preview (place dividers evenly in effective balls)
  const dividerPositions = useMemo(() => {
    const pos = new Set<number>();
    const gaps = divEffectiveN - 1;
    const needed = divM - 1;
    for (let i = 1; i <= needed; i += 1) {
      const idx = Math.max(1, Math.min(gaps, Math.round((i * divEffectiveN) / divM)));
      let chosen = idx;
      while (pos.has(chosen) && chosen < gaps) chosen += 1;
      while (pos.has(chosen) && chosen > 1) chosen -= 1;
      pos.add(chosen);
    }
    return pos;
  }, [divEffectiveN, divM]);

  const derVal = DERANGEMENT_TABLE[derN] ?? 0;
  const ringVal = factorial(Math.max(0, derN - 1));
  const linearVal = factorial(derN);

  return (
    <section
      data-visual-lab="sl-perm-models"
      className="space-y-3 riso-sheet p-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Layers className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 排列组合四大核心模型演示器
          </h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["bundle", "① 捆绑法"],
              ["gap", "② 插空法"],
              ["divider", "③ 隔板法"],
              ["derange", "④ 错排 & 环形"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                "min-h-[36px] rounded-control border px-2.5 py-1 text-xs transition-colors",
                tab === id
                  ? "border-accent bg-accent-soft font-medium text-accent"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: 捆绑法 */}
      {tab === "bundle" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>总元素数 n</span>
                <strong className="font-mono tabular-nums text-ink">{bundleN} 个</strong>
              </span>
              <input
                type="range"
                min={4}
                max={8}
                step={1}
                value={bundleN}
                onChange={(e) => {
                  const nextN = Number(e.target.value);
                  setBundleN(nextN);
                  if (bundleM >= nextN) setBundleM(nextN - 1);
                }}
                aria-label="调整总元素数 n"
                className="w-full accent-accent"
              />
            </label>

            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>必须相邻的元素数 m</span>
                <strong className="font-mono tabular-nums text-accent">{safeBundleM} 个捆成 1 团</strong>
              </span>
              <input
                type="range"
                min={2}
                max={Math.min(4, bundleN - 1)}
                step={1}
                value={safeBundleM}
                onChange={(e) => setBundleM(Number(e.target.value))}
                aria-label="调整相邻元素数 m"
                className="w-full accent-accent"
              />
            </label>
          </div>

          {/* Visual Element Pills */}
          <div className="rounded-control border border-line bg-surface-2/40 p-3 space-y-2">
            <p className="text-2xs text-subtle">
              视觉模型：把 {safeBundleM} 个相邻元素捆成「1 个大整体」，与其余 {bundleN - safeBundleM}{" "}
              个元素共构成 <strong>{bundleUnits} 个大单位</strong> 排队
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-control border-2 border-dashed border-accent bg-accent-soft/45 px-2.5 py-1.5">
                <span className="mr-1 text-2xs font-semibold text-accent">捆绑大块</span>
                {Array.from({ length: safeBundleM }, (_, i) => (
                  <span
                    key={i}
                    className="inline-flex size-7 items-center justify-center rounded-control bg-accent font-mono text-xs font-bold text-accent-ink"
                  >
                    A{i + 1}
                  </span>
                ))}
              </div>
              {Array.from({ length: bundleN - safeBundleM }, (_, i) => (
                <span
                  key={i}
                  className="inline-flex size-9 items-center justify-center rounded-control border border-line-strong/40 bg-surface font-mono text-xs font-semibold text-ink"
                >
                  B{i + 1}
                </span>
              ))}
            </div>
          </div>

          {/* Step-by-step formula */}
          <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
            <div className="rounded-control border border-line bg-surface-2/50 p-2.5 text-xs">
              <p className="text-2xs text-subtle">① 整体外部全排</p>
              <p className="mt-1 font-mono font-bold tabular-nums text-ink">
                A({bundleUnits}, {bundleUnits}) = {bundleUnits}! = {bundleOuter.toLocaleString()}
              </p>
            </div>
            <div className="rounded-control border border-accent/35 bg-accent-soft/30 p-2.5 text-xs">
              <p className="text-2xs text-subtle">② 捆绑内部松绑全排</p>
              <p className="mt-1 font-mono font-bold tabular-nums text-accent">
                A({safeBundleM}, {safeBundleM}) = {safeBundleM}! = {bundleInner.toLocaleString()}
              </p>
            </div>
            <div className="rounded-control border border-positive/40 bg-positive-soft/40 p-2.5 text-xs">
              <p className="text-2xs text-subtle">③ 分步相乘得总排法</p>
              <p className="mt-1 font-mono text-sm font-bold tabular-nums text-positive">
                {bundleOuter.toLocaleString()} × {bundleInner.toLocaleString()} ={" "}
                {bundleTotal.toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 2: 插空法 */}
      {tab === "gap" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>先排的其余元素 n</span>
                <strong className="font-mono tabular-nums text-ink">
                  {gapN} 个 ⇒ 产生 {gapSlots} 个空位
                </strong>
              </span>
              <input
                type="range"
                min={2}
                max={6}
                step={1}
                value={gapN}
                onChange={(e) => {
                  const nextN = Number(e.target.value);
                  setGapN(nextN);
                  if (gapM > nextN + 1) setGapM(nextN + 1);
                }}
                aria-label="调整先排元素数 n"
                className="w-full accent-accent"
              />
            </label>

            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>不相邻的插入元素 m</span>
                <strong className="font-mono tabular-nums text-mark">
                  {safeGapM} 个（最多 {gapSlots} 个）
                </strong>
              </span>
              <input
                type="range"
                min={1}
                max={gapSlots}
                step={1}
                value={safeGapM}
                onChange={(e) => setGapM(Number(e.target.value))}
                aria-label="调整不相邻元素数 m"
                className="w-full accent-accent"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-muted">
              <input
                type="checkbox"
                checked={gapIdentical}
                onChange={(e) => setGapIdentical(e.target.checked)}
                className="accent-accent"
              />
              插入元素完全相同（改用组合 C({gapSlots}, {safeGapM})，如不相邻熄灯/选座位）
            </label>
          </div>

          {/* Visual Slots with ^ carets */}
          <div className="rounded-control border border-line bg-surface-2/40 p-3 space-y-2">
            <p className="text-2xs text-subtle">
              视觉模型：先排 {gapN} 个主体，自动形成 <strong>{gapSlots} 个「^」空位</strong>（含两端），挑{" "}
              {safeGapM} 个插入即绝对不相邻
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {Array.from({ length: gapSlots }, (_, slotIdx) => {
                const filled = slotIdx < safeGapM;
                return (
                  <div key={slotIdx} className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "inline-flex h-8 min-w-[34px] items-center justify-center rounded-control border px-1.5 font-mono text-xs font-bold",
                        filled
                          ? "border-mark bg-mark text-mark-ink"
                          : "border-dashed border-line-strong/50 bg-surface text-subtle",
                      )}
                      title={filled ? `空位 ${slotIdx + 1}：已插入` : `空位 ${slotIdx + 1}：空闲`}
                    >
                      {filled ? (gapIdentical ? "★" : `X${slotIdx + 1}`) : "^"}
                    </span>
                    {slotIdx < gapN ? (
                      <span className="inline-flex size-9 items-center justify-center rounded-control border border-line-strong/40 bg-surface font-mono text-xs font-semibold text-ink">
                        O{slotIdx + 1}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step-by-step formula */}
          <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
            <div className="rounded-control border border-line bg-surface-2/50 p-2.5 text-xs">
              <p className="text-2xs text-subtle">① 先排其余 n 个主体</p>
              <p className="mt-1 font-mono font-bold tabular-nums text-ink">
                A({gapN}, {gapN}) = {gapN}! = {gapOuter.toLocaleString()}
              </p>
            </div>
            <div className="rounded-control border border-mark/35 bg-mark-soft/30 p-2.5 text-xs">
              <p className="text-2xs text-subtle">② 从 {gapSlots} 空位选 {safeGapM} 个插入</p>
              <p className="mt-1 font-mono font-bold tabular-nums text-mark">
                {gapIdentical ? "C" : "A"}({gapSlots}, {safeGapM}) = {gapInsert.toLocaleString()}
              </p>
            </div>
            <div className="rounded-control border border-positive/40 bg-positive-soft/40 p-2.5 text-xs">
              <p className="text-2xs text-subtle">③ 总排法</p>
              <p className="mt-1 font-mono text-sm font-bold tabular-nums text-positive">
                {gapOuter.toLocaleString()} × {gapInsert.toLocaleString()} ={" "}
                {gapTotal.toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 3: 隔板法 */}
      {tab === "divider" ? (
        <div className="space-y-3">
          {/* Sub-mode switcher */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["standard", "标准型（每人 ≥ 1）"],
                ["zero", "允许为 0（先借后分）"],
                ["atleast", "至少 ≥ k（先发再分）"],
              ] as const
            ).map(([sub, label]) => (
              <button
                key={sub}
                type="button"
                onClick={() => setDivSub(sub)}
                className={cn(
                  "min-h-[36px] rounded-control border px-2.5 py-1 text-2xs transition-colors",
                  divSub === sub
                    ? "border-mark bg-mark-soft font-medium text-mark"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div
            className={cn(
              "grid grid-cols-1 gap-3",
              divSub === "atleast" ? "md:grid-cols-3" : "md:grid-cols-2",
            )}
          >
            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>相同元素总数 n</span>
                <strong className="font-mono tabular-nums text-ink">{safeDivN} 个相同球</strong>
              </span>
              <input
                type="range"
                min={minDivN}
                max={14}
                step={1}
                value={safeDivN}
                onChange={(e) => setDivN(Number(e.target.value))}
                aria-label="调整相同元素总数 n"
                className="w-full accent-accent"
              />
            </label>

            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>分给组数 / 人数 m</span>
                <strong className="font-mono tabular-nums text-accent">
                  {divM} 组（需插 {divM - 1} 块板）
                </strong>
              </span>
              <input
                type="range"
                min={2}
                max={5}
                step={1}
                value={divM}
                onChange={(e) => {
                  const nextM = Number(e.target.value);
                  setDivM(nextM);
                  const reqMin = divSub === "atleast" ? nextM * divK : divSub === "standard" ? nextM : 1;
                  if (divN < reqMin) setDivN(reqMin);
                }}
                aria-label="调整分组数 m"
                className="w-full accent-accent"
              />
            </label>

            {divSub === "atleast" ? (
              <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                <span className="flex justify-between text-muted">
                  <span>每人至少分 k 个</span>
                  <strong className="font-mono tabular-nums text-mark">k = {divK}</strong>
                </span>
                <input
                  type="range"
                  min={2}
                  max={3}
                  step={1}
                  value={divK}
                  onChange={(e) => {
                    const nextK = Number(e.target.value);
                    setDivK(nextK);
                    if (divN < divM * nextK) setDivN(divM * nextK);
                  }}
                  aria-label="调整下限 k"
                  className="w-full accent-accent"
                />
              </label>
            ) : null}
          </div>

          {/* Visual Balls + Dividers */}
          <div className="rounded-control border border-line bg-surface-2/40 p-3 space-y-2">
            <p className="text-2xs text-subtle">
              {divSub === "standard"
                ? `标准隔板：${safeDivN} 个相同球内部有 ${safeDivN - 1} 个空隙，插入 ${divM - 1} 块隔板分成 ${divM} 堆`
                : divSub === "zero"
                  ? `先借 ${divM} 个虚球（虚线）凑成 ${divEffectiveN} 球，转化为「每人 ≥ 1」标准隔板，分完再各还 1 个！`
                  : `先给 ${divM} 人每人发 ${divK - 1} 个（共预发 ${divM * (divK - 1)} 个），剩余 ${divEffectiveN} 球走标准隔板！`}
            </p>
            <div className="flex flex-wrap items-center gap-1">
              {Array.from({ length: divEffectiveN }, (_, idx) => {
                const isBorrowed = divSub === "zero" && idx >= safeDivN;
                const ballNum = idx + 1;
                return (
                  <div key={ballNum} className="flex items-center gap-1">
                    <span
                      className={cn(
                        "inline-flex size-7 items-center justify-center rounded-full font-mono text-2xs font-bold",
                        isBorrowed
                          ? "border-2 border-dashed border-accent bg-accent-soft/40 text-accent"
                          : "bg-ink text-surface",
                      )}
                      title={isBorrowed ? "借来的虚拟球" : "相同元素"}
                    >
                      {isBorrowed ? "+1" : "●"}
                    </span>
                    {ballNum < divEffectiveN ? (
                      dividerPositions.has(ballNum) ? (
                        <span
                          className="mx-0.5 inline-flex h-8 w-2 items-center justify-center rounded-sm bg-accent text-2xs font-bold text-accent-ink"
                          title="隔板"
                        >
                          |
                        </span>
                      ) : (
                        <span className="px-0.5 text-2xs text-subtle/60">·</span>
                      )
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Formula Card */}
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            <div className="rounded-control border border-line bg-surface-2/50 p-2.5 text-xs">
              <p className="text-2xs text-subtle">转化为标准隔板式</p>
              <p className="mt-1 font-mono font-bold tabular-nums text-ink">
                {divSub === "standard"
                  ? `C(${safeDivN} − 1, ${divM} − 1) = C(${divEffectiveN - 1}, ${divM - 1})`
                  : divSub === "zero"
                    ? `C(${safeDivN} + ${divM} − 1, ${divM} − 1) = C(${divEffectiveN - 1}, ${divM - 1})`
                    : `n' = ${safeDivN} − ${divM}×${divK - 1} = ${divEffectiveN} ⇒ C(${divEffectiveN - 1}, ${divM - 1})`}
              </p>
            </div>
            <div className="rounded-control border border-positive/40 bg-positive-soft/40 p-2.5 text-xs">
              <p className="text-2xs text-subtle">分配方案总数</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-positive">
                {divAns.toLocaleString()} 种
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 4: 错位重排 & 环形排列 */}
      {tab === "derange" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-2xs text-subtle">选择元素个数 n：</span>
            {[1, 2, 3, 4, 5, 6].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setDerN(val)}
                className={cn(
                  "min-h-[36px] min-w-[44px] rounded-control border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums transition-colors",
                  derN === val
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                n = {val}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {/* Left: 错位重排 */}
            <div className="space-y-2.5 rounded-control border border-line bg-surface-2/40 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ink">① 错位重排 Dₙ（全不归原位）</span>
                <span className="font-mono text-sm font-bold tabular-nums text-accent">
                  D{derN} = {derVal}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5 text-center font-mono text-2xs tabular-nums">
                {[1, 2, 3, 4, 5].map((k) => (
                  <div
                    key={k}
                    className={cn(
                      "rounded border px-1.5 py-1.5",
                      derN === k
                        ? "border-accent bg-accent-soft font-bold text-accent"
                        : "border-line bg-surface text-muted",
                    )}
                  >
                    <div>D{k}</div>
                    <div className="text-xs font-bold">{DERANGEMENT_TABLE[k]}</div>
                  </div>
                ))}
              </div>

              <p className="font-mono text-2xs text-muted">
                {derN <= 2
                  ? "必背口诀：D₁=0，D₂=1，D₃=2，D₄=9，D₅=44（考场直接秒代！）"
                  : `递推验证：D${derN} = (${derN}−1)×(D${derN - 1} + D${derN - 2}) = ${derN - 1}×(${DERANGEMENT_TABLE[derN - 1]} + ${DERANGEMENT_TABLE[derN - 2]}) = ${derVal}`}
              </p>

              <div className="rounded border border-line bg-surface px-2.5 py-2 text-2xs text-muted">
                <strong className="text-ink">考场高频组合：</strong>
                {derN >= 3
                  ? `${derN} 封信恰有 1 封贴对 = C(${derN}, 1) × D${derN - 1} = ${derN} × ${DERANGEMENT_TABLE[derN - 1]} = ${derN * (DERANGEMENT_TABLE[derN - 1] ?? 0)} 种`
                  : "选 n ≥ 3 可查看「恰有 k 封贴对 = C(n,k)·Dₙ₋ₖ」演练。"}
              </div>
            </div>

            {/* Right: 环形排列 */}
            <div className="space-y-2 rounded-control border border-line bg-surface-2/40 p-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink">
                  <Lock className="size-3.5 text-mark" aria-hidden />
                  ② 环形排列 Qₙ = (n − 1)!
                </span>
                <span className="font-mono text-sm font-bold tabular-nums text-mark">
                  ({derN} − 1)! = {ringVal}
                </span>
              </div>

              <svg
                viewBox="0 0 240 124"
                className="mx-auto w-full max-w-[240px]"
                role="img"
                aria-label="环形排列固定1人示意图"
              >
                <circle
                  cx="120"
                  cy="62"
                  r="42"
                  fill="none"
                  stroke="var(--line-strong)"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                />
                {Array.from({ length: derN }, (_, i) => {
                  const angle = (i / derN) * 2 * Math.PI - Math.PI / 2;
                  const cx = 120 + 42 * Math.cos(angle);
                  const cy = 62 + 42 * Math.sin(angle);
                  const isPinned = i === 0;
                  return (
                    <g key={i}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r="12"
                        fill={isPinned ? "var(--accent)" : "var(--surface)"}
                        stroke={isPinned ? "var(--accent)" : "var(--mark)"}
                        strokeWidth="2"
                      />
                      <text
                        x={cx}
                        y={cy + 3.5}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill={isPinned ? "var(--accent-ink)" : "var(--ink)"}
                      >
                        {isPinned ? "定1" : i + 1}
                      </text>
                    </g>
                  );
                })}
                <text x="120" y="60" textAnchor="middle" fontSize="10" fill="var(--subtle)">
                  固定 1 号
                </text>
                <text x="120" y="73" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--mark)">
                  余 {Math.max(0, derN - 1)} 人全排
                </text>
              </svg>

              <p className="font-mono text-2xs tabular-nums text-muted">
                直线全排 {derN}! = {linearVal}，因旋转 {derN} 次同构 ⇒ 环形 = {linearVal} ÷ {derN} ={" "}
                <strong className="text-ink">{ringVal}</strong>
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

// ============================================================================
// 4. 平面几何三大秒杀画板（sl-geo-models）
// ============================================================================

type GeoTab = "curtain" | "scale" | "butterfly";

function GeoModelsLab() {
  const [tab, setTab] = useState<GeoTab>("curtain");

  // Curtain state
  const [pOffset, setPOffset] = useState(140); // x position along top rail [45..455]
  const [baseLen, setBaseLen] = useState(10);
  const [heightLen, setHeightLen] = useState(6);

  // Scale state
  const [k, setK] = useState(2);

  // Butterfly state
  const [s1, setS1] = useState(4);
  const [s2, setS2] = useState(6);
  const [s4, setS4] = useState(6);
  const [isTrapezoid, setIsTrapezoid] = useState(true);

  const effectiveS4 = isTrapezoid ? s2 : s4;
  const s3 = (s2 * effectiveS4) / Math.max(1, s1);

  // Curtain SVG geometry
  const railY1 = 36;
  const railY2 = 148;
  const baseHalfPx = baseLen * 12;
  const ax = 250 - baseHalfPx / 2;
  const bx = 250 + baseHalfPx / 2;
  const curtainArea = (baseLen * heightLen) / 2;

  // Butterfly SVG geometry (dynamically shaped by ratio, stays clean & convex)
  const butterflyGeo = useMemo(() => {
    const ox = 250;
    const oy = 86;
    const topRatio = Math.sqrt(s1 / Math.max(0.25, s3));
    const clampR = Math.min(1.6, Math.max(0.45, topRatio));
    const topDy = Math.min(62, Math.max(26, 44 * Math.sqrt(clampR)));
    const botDy = Math.min(66, Math.max(30, 44 / Math.sqrt(clampR)));
    const leftScale = Math.min(1.35, Math.max(0.65, Math.sqrt(s2 / Math.max(1, effectiveS4))));

    // Diagonals pass through O(ox, oy): A->O->C and B->O->D
    const aX = ox - 76 * Math.sqrt(clampR) * leftScale;
    const aY = oy - topDy;
    const bX = ox + 76 * Math.sqrt(clampR) / leftScale;
    const bY = isTrapezoid ? aY : oy - topDy * (0.82 + 0.18 * (effectiveS4 / Math.max(1, s2)));

    // Extend rays AO -> C and BO -> D with uniform ray scaling to preserve strict collinearity
    const cFactor = botDy / Math.max(10, oy - aY);
    const dFactor = botDy / Math.max(10, oy - bY);
    const rawC = { x: ox + (ox - aX) * cFactor, y: oy + (oy - aY) * cFactor };
    const rawD = { x: ox + (ox - bX) * dFactor, y: isTrapezoid ? rawC.y : oy + (oy - bY) * dFactor };

    const fitRay = (pt: { x: number; y: number }) => {
      const dx = pt.x - ox;
      const dy = pt.y - oy;
      let scale = 1;
      if (pt.x < 36 && dx < 0) scale = Math.min(scale, (36 - ox) / dx);
      if (pt.x > 464 && dx > 0) scale = Math.min(scale, (464 - ox) / dx);
      if (pt.y < 16 && dy < 0) scale = Math.min(scale, (16 - oy) / dy);
      if (pt.y > 166 && dy > 0) scale = Math.min(scale, (166 - oy) / dy);
      return { x: ox + dx * scale, y: oy + dy * scale };
    };

    return {
      A: fitRay({ x: aX, y: aY }),
      B: fitRay({ x: bX, y: bY }),
      C: fitRay(rawC),
      D: fitRay(rawD),
      O: { x: ox, y: oy },
    };
  }, [s1, s2, effectiveS4, s3, isTrapezoid]);

  const centroid = (
    p1: { x: number; y: number },
    p2: { x: number; y: number },
    p3: { x: number; y: number },
  ) => ({
    x: (p1.x + p2.x + p3.x) / 3,
    y: (p1.y + p2.y + p3.y) / 3,
  });

  const cS1 = centroid(butterflyGeo.A, butterflyGeo.B, butterflyGeo.O);
  const cS2 = centroid(butterflyGeo.A, butterflyGeo.D, butterflyGeo.O);
  const cS3 = centroid(butterflyGeo.D, butterflyGeo.C, butterflyGeo.O);
  const cS4 = centroid(butterflyGeo.B, butterflyGeo.C, butterflyGeo.O);

  const intK = Number.isInteger(k) && k >= 2 ? k : 0;

  return (
    <section
      data-visual-lab="sl-geo-models"
      className="space-y-3 riso-sheet p-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Shapes className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 平面几何三大秒杀画板
          </h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["curtain", "① 拉窗帘（等积变形）"],
              ["scale", "② 相似放缩定律"],
              ["butterfly", "③ 四边形蝴蝶定理"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                "min-h-[36px] rounded-control border px-2.5 py-1 text-xs transition-colors",
                tab === id
                  ? "border-accent bg-accent-soft font-medium text-accent"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: 拉窗帘 */}
      {tab === "curtain" ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <label className="space-y-1 rounded-control border border-accent/40 bg-accent-soft/25 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>拖动顶线动点 P</span>
                <strong className="font-mono tabular-nums text-accent">
                  横向偏移 {pOffset - 250} px
                </strong>
              </span>
              <input
                type="range"
                min={55}
                max={445}
                step={5}
                value={pOffset}
                onChange={(e) => setPOffset(Number(e.target.value))}
                aria-label="沿平行线拖动顶点 P"
                className="w-full accent-accent"
              />
            </label>

            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>固定底边 b</span>
                <strong className="font-mono tabular-nums text-ink">{baseLen} cm</strong>
              </span>
              <input
                type="range"
                min={4}
                max={16}
                step={1}
                value={baseLen}
                onChange={(e) => setBaseLen(Number(e.target.value))}
                aria-label="调整底边长度 b"
                className="w-full accent-accent"
              />
            </label>

            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>平行线间距 h</span>
                <strong className="font-mono tabular-nums text-mark">{heightLen} cm</strong>
              </span>
              <input
                type="range"
                min={3}
                max={12}
                step={1}
                value={heightLen}
                onChange={(e) => setHeightLen(Number(e.target.value))}
                aria-label="调整高 h"
                className="w-full accent-accent"
              />
            </label>
          </div>

          <div className="overflow-x-auto rounded-control border border-line bg-surface-2/40 p-2">
            <svg
              viewBox="0 0 500 184"
              className="mx-auto w-full max-w-[500px]"
              role="img"
              aria-label="拉窗帘等积变形动态图"
            >
              {/* Parallel lines L1 & L2 */}
              <line x1="24" y1={railY1} x2="476" y2={railY1} stroke="var(--line-strong)" strokeWidth="2" />
              <line x1="24" y1={railY2} x2="476" y2={railY2} stroke="var(--line-strong)" strokeWidth="2" />
              <text
                x={pOffset < 230 ? 470 : 30}
                y={railY1 - 8}
                textAnchor={pOffset < 230 ? "end" : "start"}
                fontSize="11"
                fontWeight="700"
                fill="var(--subtle)"
              >
                L₁（平行轨道 L₁ ∥ L₂）
              </text>
              <text x="30" y={railY2 + 16} fontSize="11" fontWeight="700" fill="var(--subtle)">
                L₂
              </text>

              {/* Ghost reference triangle (P0 centered) */}
              <polygon
                points={`250,${railY1} ${ax},${railY2} ${bx},${railY2}`}
                fill="none"
                stroke="var(--line)"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />

              {/* Active morphing triangle PAB */}
              <polygon
                points={`${pOffset},${railY1} ${ax},${railY2} ${bx},${railY2}`}
                fill="var(--accent-soft)"
                stroke="var(--accent)"
                strokeWidth="2.4"
              />

              {/* Altitude line */}
              <line
                x1={pOffset}
                y1={railY1}
                x2={pOffset}
                y2={railY2}
                stroke="var(--mark)"
                strokeWidth="1.8"
                strokeDasharray="4 3"
              />
              {/* Right angle mark */}
              <polyline
                points={`${pOffset},${railY2 - 8} ${pOffset + 8},${railY2 - 8} ${pOffset + 8},${railY2}`}
                fill="none"
                stroke="var(--mark)"
                strokeWidth="1.4"
              />
              <text
                x={pOffset + 12}
                y={(railY1 + railY2) / 2 + 4}
                fontSize="11.5"
                fontWeight="700"
                fill="var(--mark)"
              >
                h = {heightLen}（恒定）
              </text>

              {/* Base highlight */}
              <line x1={ax} y1={railY2} x2={bx} y2={railY2} stroke="var(--ink)" strokeWidth="4" />
              <text x={(ax + bx) / 2} y={railY2 + 17} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--ink)">
                固定底 b = {baseLen}
              </text>

              {/* Vertices */}
              <circle cx={pOffset} cy={railY1} r="7" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
              <text x={pOffset} y={railY1 - 12} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--accent)">
                动点 P
              </text>
              <circle cx={ax} cy={railY2} r="4.5" fill="var(--ink)" />
              <circle cx={bx} cy={railY2} r="4.5" fill="var(--ink)" />
              <text x={ax - 10} y={railY2 + 15} fontSize="11" fontWeight="700" fill="var(--ink)">
                A
              </text>
              <text x={bx + 6} y={railY2 + 15} fontSize="11" fontWeight="700" fill="var(--ink)">
                B
              </text>
            </svg>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-positive/40 bg-positive-soft/40 px-3 py-2.5 text-xs">
            <span className="font-mono font-bold tabular-nums text-positive">
              面积 S = ½ × b × h = ½ × {baseLen} × {heightLen} = {fmtNum(curtainArea, 1)} cm²（无论 P 怎么拉，面积严格恒定！）
            </span>
            <span className="text-2xs text-muted">
              考场口诀：见平行线求不规则阴影，拉顶点到端点变规则直角/等腰图形！
            </span>
          </div>
        </div>
      ) : null}

      {/* TAB 2: 相似放缩定律 */}
      {tab === "scale" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface-2/60 p-3 text-xs">
            <label className="flex flex-1 flex-col gap-1.5 min-w-[200px]">
              <span className="flex justify-between text-muted">
                <span>相似放缩系数 k</span>
                <strong className="font-mono text-sm tabular-nums text-accent">
                  k = {fmtNum(k, 1)} 倍
                </strong>
              </span>
              <input
                type="range"
                min={0.5}
                max={3.0}
                step={0.1}
                value={k}
                onChange={(e) => setK(Number(e.target.value))}
                aria-label="调整相似放缩倍数 k"
                className="w-full accent-accent"
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {[0.5, 1.5, 2, 3].map((presetK) => (
                <button
                  key={presetK}
                  type="button"
                  onClick={() => setK(presetK)}
                  className={cn(
                    "min-h-[36px] rounded-control border px-2.5 py-1 font-mono text-2xs font-semibold tabular-nums transition-colors",
                    Math.abs(k - presetK) < 0.01
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-line bg-surface text-muted hover:text-ink",
                  )}
                >
                  {presetK}×
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto rounded-control border border-line bg-surface-2/40 p-2">
            <svg
              viewBox="0 0 520 176"
              className="mx-auto w-full max-w-[520px]"
              role="img"
              aria-label="相似图形放缩对比图"
            >
              {/* Original square (side = 42px) */}
              <rect
                x="58"
                y="108"
                width="42"
                height="42"
                fill="var(--mark-soft)"
                stroke="var(--mark)"
                strokeWidth="2"
              />
              <text x="79" y="133" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--mark)">
                原图 1×
              </text>
              <text x="79" y="165" textAnchor="middle" fontSize="10.5" fill="var(--muted)">
                边长 = 1，面积 = 1
              </text>

              {/* Arrow */}
              <text x="155" y="102" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--accent)">
                × {fmtNum(k, 1)} →
              </text>

              {/* Scaled square (side = 42 * k) */}
              {(() => {
                const side = 42 * k;
                const sx = 210;
                const sy = 150 - side;
                return (
                  <g>
                    <rect
                      x={sx}
                      y={sy}
                      width={side}
                      height={side}
                      fill="var(--accent-soft)"
                      stroke="var(--accent)"
                      strokeWidth="2.2"
                    />
                    {/* Integer unit grid proof when k = 2 or 3 */}
                    {intK >= 2
                      ? Array.from({ length: intK - 1 }, (_, i) => {
                          const stepPx = side / intK;
                          const pos = (i + 1) * stepPx;
                          return (
                            <g key={i}>
                              <line
                                x1={sx + pos}
                                y1={sy}
                                x2={sx + pos}
                                y2={sy + side}
                                stroke="var(--accent)"
                                strokeWidth="1"
                                strokeDasharray="3 3"
                              />
                              <line
                                x1={sx}
                                y1={sy + pos}
                                x2={sx + side}
                                y2={sy + pos}
                                stroke="var(--accent)"
                                strokeWidth="1"
                                strokeDasharray="3 3"
                              />
                            </g>
                          );
                        })
                      : null}
                    <text
                      x={sx + side / 2}
                      y={sy + side / 2 + 4}
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight="700"
                      fill="var(--accent)"
                    >
                      面积 = {fmtNum(k * k, 2)}×
                    </text>
                    <text x={sx + side / 2} y="165" textAnchor="middle" fontSize="10.5" fill="var(--muted)">
                      边长 = {fmtNum(k, 1)}
                      {intK >= 2 ? `（肉眼可见 ${intK * intK} 块原面积）` : ""}
                    </text>
                  </g>
                );
              })()}

              {/* Right visual bar chart comparing k, k^2, k^3 */}
              <g transform="translate(362, 22)">
                <text x="68" y="8" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--ink)">
                  维度指数级放大对比
                </text>
                {(
                  [
                    { label: "1D 线/周长", val: k, color: "var(--mark)", y: 28 },
                    { label: "2D 面积", val: k * k, color: "var(--accent)", y: 66 },
                    { label: "3D 体积", val: k * k * k, color: "var(--warning)", y: 104 },
                  ] as const
                ).map((row) => {
                  const maxBar = 27; // 3^3
                  const w = Math.max(6, Math.min(130, (row.val / maxBar) * 130));
                  return (
                    <g key={row.label}>
                      <text x="0" y={row.y} fontSize="10" fill="var(--muted)">
                        {row.label}：{fmtNum(row.val, 2)}×
                      </text>
                      <rect x="0" y={row.y + 5} width="130" height="12" rx="4" fill="var(--surface)" stroke="var(--line)" />
                      <rect x="0" y={row.y + 5} width={w} height="12" rx="4" fill={row.color} />
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>

          <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
            <div className="rounded-control border border-mark/35 bg-mark-soft/30 p-2.5 text-xs">
              <p className="text-2xs text-subtle">周长 / 半径 / 高（1 次方）</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-mark">
                k = {fmtNum(k, 2)} 倍
              </p>
            </div>
            <div className="rounded-control border border-accent/35 bg-accent-soft/30 p-2.5 text-xs">
              <p className="text-2xs text-subtle">表面积 / 截面积（2 次方）</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-accent">
                k² = {fmtNum(k * k, 2)} 倍
              </p>
            </div>
            <div className="rounded-control border border-warning/40 bg-warning-soft/40 p-2.5 text-xs">
              <p className="text-2xs text-subtle">体积 / 容积（3 次方）</p>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-warning">
                k³ = {fmtNum(k * k * k, 2)} 倍
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 3: 四边形蝴蝶定理 */}
      {tab === "butterfly" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-control border border-mark/40 bg-mark-soft/30 px-3 py-1 font-medium text-ink">
              <input
                type="checkbox"
                checked={isTrapezoid}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsTrapezoid(checked);
                  if (checked) setS4(s2);
                }}
                className="accent-accent"
              />
              梯形特例（上底 AB ∥ 下底 CD ⇒ 左右两翼面积必然相等 S₂ = S₄）
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsTrapezoid(true);
                  setS1(4);
                  setS2(6);
                  setS4(6);
                }}
                className="min-h-[36px] rounded-control border border-line bg-surface-2 px-2.5 py-1 text-2xs text-muted hover:text-ink"
              >
                梯形预设 4∶6∶6∶9
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsTrapezoid(false);
                  setS1(28);
                  setS2(14);
                  setS4(20);
                }}
                className="min-h-[36px] rounded-control border border-accent/40 bg-accent-soft/30 px-2.5 py-1 text-2xs font-medium text-accent hover:bg-accent-soft/50"
              >
                2026 广东菜地真题（×10 m²）
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>上方区域 S₁</span>
                <strong className="font-mono tabular-nums text-accent">{s1}</strong>
              </span>
              <input
                type="range"
                min={1}
                max={30}
                step={1}
                value={s1}
                onChange={(e) => setS1(Number(e.target.value))}
                aria-label="调整上方面积 S1"
                className="w-full accent-accent"
              />
            </label>

            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>左翼区域 S₂</span>
                <strong className="font-mono tabular-nums text-mark">{s2}</strong>
              </span>
              <input
                type="range"
                min={1}
                max={24}
                step={1}
                value={s2}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setS2(next);
                  if (isTrapezoid) setS4(next);
                }}
                aria-label="调整左翼面积 S2"
                className="w-full accent-accent"
              />
            </label>

            <label
              className={cn(
                "space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs",
                isTrapezoid && "opacity-75",
              )}
            >
              <span className="flex justify-between text-muted">
                <span>右翼区域 S₄ {isTrapezoid ? "（已锁定 = S₂）" : ""}</span>
                <strong className="font-mono tabular-nums text-mark">{effectiveS4}</strong>
              </span>
              <input
                type="range"
                min={1}
                max={24}
                step={1}
                disabled={isTrapezoid}
                value={effectiveS4}
                onChange={(e) => setS4(Number(e.target.value))}
                aria-label="调整右翼面积 S4"
                className="w-full accent-accent"
              />
            </label>
          </div>

          <div className="overflow-x-auto rounded-control border border-line bg-surface-2/40 p-2">
            <svg
              viewBox="0 0 500 184"
              className="mx-auto w-full max-w-[500px]"
              role="img"
              aria-label="四边形蝴蝶定理面积交互图"
            >
              {/* S1 Top triangle AOB */}
              <polygon
                points={`${butterflyGeo.A.x},${butterflyGeo.A.y} ${butterflyGeo.B.x},${butterflyGeo.B.y} ${butterflyGeo.O.x},${butterflyGeo.O.y}`}
                fill="var(--accent-soft)"
                stroke="var(--ink)"
                strokeWidth="1.6"
              />
              {/* S2 Left triangle AOD */}
              <polygon
                points={`${butterflyGeo.A.x},${butterflyGeo.A.y} ${butterflyGeo.D.x},${butterflyGeo.D.y} ${butterflyGeo.O.x},${butterflyGeo.O.y}`}
                fill="var(--mark-soft)"
                stroke="var(--ink)"
                strokeWidth="1.6"
              />
              {/* S4 Right triangle BOC */}
              <polygon
                points={`${butterflyGeo.B.x},${butterflyGeo.B.y} ${butterflyGeo.C.x},${butterflyGeo.C.y} ${butterflyGeo.O.x},${butterflyGeo.O.y}`}
                fill="var(--mark-soft)"
                stroke="var(--ink)"
                strokeWidth="1.6"
              />
              {/* S3 Bottom triangle DOC (calculated) */}
              <polygon
                points={`${butterflyGeo.D.x},${butterflyGeo.D.y} ${butterflyGeo.C.x},${butterflyGeo.C.y} ${butterflyGeo.O.x},${butterflyGeo.O.y}`}
                fill="var(--warning-soft)"
                stroke="var(--ink)"
                strokeWidth="1.8"
              />

              {/* Vertices labels */}
              <text x={butterflyGeo.A.x - 14} y={butterflyGeo.A.y + 4} fontSize="11.5" fontWeight="700" fill="var(--ink)">
                A
              </text>
              <text x={butterflyGeo.B.x + 8} y={butterflyGeo.B.y + 4} fontSize="11.5" fontWeight="700" fill="var(--ink)">
                B
              </text>
              <text x={butterflyGeo.C.x + 8} y={butterflyGeo.C.y + 4} fontSize="11.5" fontWeight="700" fill="var(--ink)">
                C
              </text>
              <text x={butterflyGeo.D.x - 14} y={butterflyGeo.D.y + 4} fontSize="11.5" fontWeight="700" fill="var(--ink)">
                D
              </text>
              <circle cx={butterflyGeo.O.x} cy={butterflyGeo.O.y} r="3.5" fill="var(--ink)" />

              {/* Area labels */}
              <text x={cS1.x} y={cS1.y + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--accent)">
                S₁={s1}
              </text>
              <text x={cS2.x} y={cS2.y + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--mark)">
                S₂={s2}
              </text>
              <text x={cS4.x} y={cS4.y + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--mark)">
                S₄={effectiveS4}
              </text>
              <text x={cS3.x} y={cS3.y + 4} textAnchor="middle" fontSize="12.5" fontWeight="700" fill="var(--warning)">
                S₃={fmtNum(s3, 2)}
              </text>
            </svg>
          </div>

          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            <div className="rounded-control border border-warning/40 bg-warning-soft/40 p-2.5 text-xs">
              <p className="text-2xs text-subtle">核心结论（对角乘积相等）</p>
              <p className="mt-1 font-mono font-bold tabular-nums text-ink">
                S₃ = (S₂ × S₄) ÷ S₁ = ({s2} × {effectiveS4}) ÷ {s1} ={" "}
                <span className="text-warning">{fmtNum(s3, 2)}</span>
              </p>
              <p className="mt-0.5 font-mono text-2xs tabular-nums text-muted">
                验算：S₁×S₃ = {fmtNum(s1 * s3, 2)} ＝ S₂×S₄ = {s2 * effectiveS4}
              </p>
            </div>
            <div className="rounded-control border border-line bg-surface-2/50 p-2.5 text-xs leading-5 text-muted">
              <strong className="text-ink">比例证明：</strong>
              等高三角形面积比等于底边比 ⇒{" "}
              <span className="font-mono text-ink">AO ∶ OC = S₁ ∶ S₄ = S₂ ∶ S₃</span>
              {isTrapezoid
                ? `；梯形中上下相似，上底∶下底 = √S₁∶√S₃ = ${fmtNum(Math.sqrt(s1), 2)}∶${fmtNum(Math.sqrt(s3), 2)}。`
                : "；任意凸四边形均严格成立！"}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

// ============================================================================
// 统一导出入口
// ============================================================================

export function ShuliangVisualLab({ labKind }: { labKind: ShuliangVisualLabKind }) {
  switch (labKind) {
    case "sl-cross-lever":
      return <CrossLeverLab />;
    case "sl-travel-sandbox":
      return <TravelSandboxLab />;
    case "sl-perm-models":
      return <PermModelsLab />;
    case "sl-geo-models":
      return <GeoModelsLab />;
    case "sl-indef-solver":
      return <IndefSolverLab />;
    case "sl-venn-builder":
      return <VennBuilderLab />;
    case "sl-prob-simulator":
      return <ProbSimulatorLab />;
  }
}
