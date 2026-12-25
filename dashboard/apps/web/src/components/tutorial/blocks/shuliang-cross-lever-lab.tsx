"use client";

import { useId, useMemo, useState } from "react";
import {
  Coordinates,
  Line,
  Mafs,
  MovablePoint,
  Polygon,
  Text,
} from "mafs";
import "mafs/core.css";
import { Scale } from "lucide-react";
import { cn } from "@/lib/cn";
import "./mafs-risograph.css";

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
    denomTrap:
      "浓度 = 溶质 ÷ 溶液，十字交叉求出的是「溶液总质量」之比，不是溶质比。",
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
    denomTrap:
      "平均分 = 总分 ÷ 人数，十字交叉求出的是「人数」之比，不是总分比。",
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
    denomTrap:
      "高频易错：利润率 = 利润 ÷ 进价成本，交叉结果是「总成本比」（同进价时才等于销量比），绝非售价比！",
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

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function fmtNum(val: number, digits = 2): string {
  const rounded = Number(val.toFixed(digits));
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(digits).replace(/\.?0+$/, "");
}

export function ShuliangCrossLeverLab() {
  const [modeId, setModeId] = useState<CrossModeId>("solution");
  const mode = CROSS_MODES.find((m) => m.id === modeId) ?? CROSS_MODES[0]!;
  const [a, setA] = useState(20);
  const [b, setB] = useState(50);
  const [r, setR] = useState(30);
  const [total, setTotal] = useState(300);

  const aId = useId();
  const bId = useId();
  const rId = useId();
  const totalId = useId();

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

  const handleChangeA = (nextA: number) => {
    let safeA = clamp(Math.round(nextA), mode.min, mode.max);
    if (Math.abs(safeA - b) < 2) {
      safeA = b - 2 >= mode.min ? b - 2 : b + 2;
    }
    setA(safeA);
    const lo = Math.min(safeA, b) + 1;
    const hi = Math.max(safeA, b) - 1;
    setR((prev) => clamp(prev, lo, hi));
  };

  const handleChangeB = (nextB: number) => {
    let safeB = clamp(Math.round(nextB), mode.min, mode.max);
    if (Math.abs(safeB - a) < 2) {
      safeB = a + 2 <= mode.max ? a + 2 : a - 2;
    }
    setB(safeB);
    const lo = Math.min(a, safeB) + 1;
    const hi = Math.max(a, safeB) - 1;
    setR((prev) => clamp(prev, lo, hi));
  };

  const loRate = Math.min(a, b);
  const hiRate = Math.max(a, b);
  const rMin = loRate + 1;
  const rMax = hiRate - 1;
  const safeR = clamp(r, rMin, rMax);

  const diffForA = Math.abs(safeR - b);
  const diffForB = Math.abs(a - safeR);
  const [ratioA, ratioB] = simplifyRatio(diffForA, diffForB);
  const ratioSum = ratioA + ratioB;
  const partAAmount = (total * ratioA) / ratioSum;
  const partBAmount = (total * ratioB) / ratioSum;

  // 延续 a3161b3：窄区间自动收缩 Mafs viewBox.x，防止 0% 与 10% 等预设拥挤重叠
  const fullSpan = Math.max(1, mode.max - mode.min);
  const localSpan = Math.max(1, hiRate - loRate);
  const useZoom = localSpan < fullSpan * 0.35;
  const zoomPad = Math.max(2, Math.ceil(localSpan * 0.25));
  const axisMin = useZoom ? Math.max(mode.min, loRate - zoomPad) : mode.min;
  const axisMax = useZoom ? Math.min(mode.max, hiRate + zoomPad) : mode.max;
  const viewSpan = Math.max(4, axisMax - axisMin);
  const xPad = Math.max(1, viewSpan * 0.14);
  const tickStep = useMemo(() => {
    if (viewSpan <= 16) return 2;
    if (viewSpan <= 36) return 5;
    return 10;
  }, [viewSpan]);

  const armAWidth = Math.abs(safeR - a);
  const armBWidth = Math.abs(b - safeR);
  const narrowArm =
    armAWidth < viewSpan * 0.24 || armBWidth < viewSpan * 0.24;
  const triHalf = Math.max(0.35, viewSpan * 0.025);
  const endpointsClose = Math.abs(a - b) < viewSpan * 0.28;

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
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="切换十字交叉场景"
        >
          {CROSS_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={modeId === m.id}
              onClick={() => applyMode(m.id)}
              className={cn(
                "tap-control min-h-[44px] rounded-control border px-3 py-1.5 text-xs transition-colors motion-reduce:transition-none",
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

      {/* Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-2xs text-subtle">真题预设：</span>
        {mode.presets.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => applyPreset(p)}
            className={cn(
              "tap-control min-h-[44px] rounded-control border px-3 py-1.5 text-xs transition-colors motion-reduce:transition-none",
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
        <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
          <div className="flex justify-between text-muted">
            <label htmlFor={aId}>{mode.partALabel}（a）</label>
            <strong className="font-mono num text-accent">
              {a}
              {mode.unit}
            </strong>
          </div>
          <input
            id={aId}
            type="range"
            min={mode.min}
            max={mode.max}
            step={1}
            value={a}
            onChange={(e) => handleChangeA(Number(e.target.value))}
            aria-label={`调整 ${mode.partALabel} 指标 a`}
            className="w-full accent-accent"
          />
        </div>

        <div className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
          <div className="flex justify-between text-muted">
            <label htmlFor={bId}>{mode.partBLabel}（b）</label>
            <strong className="font-mono num text-mark">
              {b}
              {mode.unit}
            </strong>
          </div>
          <input
            id={bId}
            type="range"
            min={mode.min}
            max={mode.max}
            step={1}
            value={b}
            onChange={(e) => handleChangeB(Number(e.target.value))}
            aria-label={`调整 ${mode.partBLabel} 指标 b`}
            className="w-full accent-accent"
          />
        </div>

        <div className="space-y-1 rounded-control border border-accent/40 bg-accent-soft/25 p-2.5 text-xs">
          <div className="flex justify-between text-muted">
            <label htmlFor={rId}>混合后整体（r）</label>
            <strong className="font-mono num text-ink">
              {safeR}
              {mode.unit}
            </strong>
          </div>
          <input
            id={rId}
            type="range"
            min={rMin}
            max={rMax}
            step={1}
            value={safeR}
            onChange={(e) => setR(Number(e.target.value))}
            aria-label="调整混合后整体指标 r"
            className="w-full accent-accent"
          />
        </div>
      </div>

      {/* Visual: Cross Diagram + Mafs Draggable Lever */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* ① SVG 十字交叉图 */}
        <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
          <p className="mb-1 text-2xs font-medium text-subtle">
            ① 十字交叉作差图（大减小）
          </p>
          <svg
            viewBox="0 0 360 156"
            className="mx-auto w-full max-w-[360px] touch-pan-y"
            role="img"
            aria-label="十字交叉作差示意图"
          >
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
            <text x="59" y="50" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--accent)">
              {a}
              {mode.unit}
            </text>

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
            <text x="59" y="132" textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--mark)">
              {b}
              {mode.unit}
            </text>

            <line x1="108" y1="37" x2="246" y2="119" stroke="var(--accent)" strokeWidth="2" strokeDasharray="4 3" />
            <line x1="108" y1="119" x2="246" y2="37" stroke="var(--mark)" strokeWidth="2" strokeDasharray="4 3" />

            <circle cx="177" cy="78" r="26" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2" />
            <text x="177" y="73" textAnchor="middle" fontSize="10" fill="var(--subtle)">
              混合 r
            </text>
            <text x="177" y="89" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="var(--ink)">
              {safeR}
              {mode.unit}
            </text>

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
            <text x="298" y="50" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="var(--accent)">
              对应 {ratioA} 份
            </text>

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
            <text x="298" y="132" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="var(--mark)">
              对应 {ratioB} 份
            </text>

            <text x="298" y="82" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--ink)">
              ∶ 最简 {ratioA} ∶ {ratioB}
            </text>
          </svg>
        </div>

        {/* ② Mafs 可拖数轴杠杆 */}
        <div className="kg-mafs-host space-y-1.5 rounded-control border border-line bg-surface-2/40 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-2xs">
            <span className="font-medium text-subtle">
              ② Mafs 可拖数轴杠杆（直接拖端点 a/b 与黄点支点 r）
            </span>
            {useZoom ? (
              <span className="rounded border border-mark/40 bg-mark-soft px-1.5 py-0.5 font-mono num text-mark">
                已自动缩放 {axisMin}–{axisMax}
                {mode.unit}
              </span>
            ) : null}
          </div>
          <Mafs
            height={235}
            pan={false}
            zoom={false}
            preserveAspectRatio={false}
            viewBox={{ x: [axisMin - xPad, axisMax + xPad], y: [-2.8, 2.8] }}
          >
            <Coordinates.Cartesian
              subdivisions={false}
              yAxis={false}
              xAxis={{
                lines: tickStep,
                labels: false,
              }}
            />

            {/* 显式去重 x 轴刻度（规避 Mafs 边缘双影刻度且位于支点下方不遮挡） */}
            {Array.from(
              {
                length:
                  Math.floor((axisMax - Math.ceil(axisMin / tickStep) * tickStep) / tickStep) + 1,
              },
              (_, idx) => Math.ceil(axisMin / tickStep) * tickStep + idx * tickStep,
            )
              .filter((v) => v >= axisMin - 0.1 && v <= axisMax + 0.1)
              .map((tick) => (
                <Text key={tick} x={tick} y={-0.98} size={10} color="var(--subtle)">
                  {`${tick}${mode.unit}`}
                </Text>
              ))}

            {/* 杠杆主杆 */}
            <Line.Segment
              point1={[a, 0]}
              point2={[b, 0]}
              color="var(--ink)"
              weight={4.5}
            />

            {/* 力臂标尺 */}
            <Line.Segment
              point1={[a, 0.9]}
              point2={[safeR, 0.9]}
              color="var(--accent)"
              weight={1.8}
            />
            <Line.Segment
              point1={[safeR, 0.9]}
              point2={[b, 0.9]}
              color="var(--mark)"
              weight={1.8}
            />
            <Text
              x={(a + safeR) / 2}
              y={narrowArm ? 1.55 : 1.3}
              size={10}
              color="var(--accent)"
            >
              {`臂₁=${diffForB}`}
            </Text>
            <Text
              x={(safeR + b) / 2}
              y={narrowArm ? 0.52 : 1.3}
              size={10}
              color="var(--mark)"
            >
              {`臂₂=${diffForA}`}
            </Text>

            {/* 支点三角形（收束在 y=-0.56 以上，确保不遮挡下方刻度） */}
            <Polygon
              points={[
                [safeR, -0.05],
                [safeR - triHalf, -0.56],
                [safeR + triHalf, -0.56],
              ]}
              color="var(--warning)"
              fillOpacity={0.9}
              weight={1.5}
            />

            {/* 端点与支点标签 */}
            <Text x={safeR} y={2.25} size={11} color="var(--ink)">
              {`支点 r=${safeR}${mode.unit}`}
            </Text>
            <Text
              x={a}
              y={endpointsClose && a > b ? -2.25 : -1.62}
              size={10}
              color="var(--accent)"
            >
              {`a=${a} (${ratioA}份)`}
            </Text>
            <Text
              x={b}
              y={endpointsClose && b >= a ? -2.25 : -1.62}
              size={10}
              color="var(--mark)"
            >
              {`b=${b} (${ratioB}份)`}
            </Text>

            {/* 可拖动端点 A / B / 支点 R */}
            <MovablePoint
              point={[a, 0]}
              color="var(--accent)"
              constrain={([x]) => {
                let next = clamp(Math.round(x), mode.min, mode.max);
                if (Math.abs(next - b) < 2) {
                  next = b - 2 >= mode.min ? b - 2 : b + 2;
                }
                return [next, 0];
              }}
              onMove={([x]) => handleChangeA(x)}
            />
            <MovablePoint
              point={[b, 0]}
              color="var(--mark)"
              constrain={([x]) => {
                let next = clamp(Math.round(x), mode.min, mode.max);
                if (Math.abs(next - a) < 2) {
                  next = a + 2 <= mode.max ? a + 2 : a - 2;
                }
                return [next, 0];
              }}
              onMove={([x]) => handleChangeB(x)}
            />
            <MovablePoint
              point={[safeR, 0]}
              color="var(--warning)"
              constrain={([x]) => [clamp(Math.round(x), rMin, rMax), 0]}
              onMove={([x]) => setR(clamp(Math.round(x), rMin, rMax))}
            />
          </Mafs>
          <p className="text-center font-mono text-2xs num text-subtle">
            力矩平衡校验：{ratioA} × {diffForB} = {ratioA * diffForB} ＝{" "}
            {ratioB} × {diffForA} = {ratioB * diffForA}
          </p>
        </div>
      </div>

      {/* Denominator meaning + Reverse Solve */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="space-y-1.5 rounded-control border border-warning/40 bg-warning-soft/45 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="font-semibold text-ink">
              交叉最简比 ={" "}
              <span className="font-mono num text-accent">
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
            <label htmlFor={totalId} className="font-semibold text-ink">
              反向求解：已知总量求各部分
            </label>
            <span className="font-mono num text-accent">
              总量 = {total} {mode.totalUnit}
            </span>
          </div>
          <input
            id={totalId}
            type="range"
            min={mode.totalMin}
            max={mode.totalMax}
            step={mode.totalStep}
            value={total}
            onChange={(e) => setTotal(Number(e.target.value))}
            aria-label="调整混合总量"
            className="w-full accent-accent"
          />
          <div className="grid grid-cols-3 gap-2 text-center font-mono text-2xs num">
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
