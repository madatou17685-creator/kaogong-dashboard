"use client";

import { useState } from "react";
import {
  Coordinates,
  Line,
  Mafs,
  MovablePoint,
  Plot,
  Point,
  Text,
} from "mafs";
import "mafs/core.css";
import { AlertTriangle, Calculator, Ruler } from "lucide-react";
import { cn } from "@/lib/cn";
import "./mafs-risograph.css";

export type ZlxExtraVisualLabKind = "zlx-ratio-cagr-lab";

const CAGR_RULER_N4 = [
  { r: 5, ratio: 1.216 },
  { r: 10, ratio: 1.464 },
  { r: 15, ratio: 1.749 },
  { r: 20, ratio: 2.074 },
  { r: 25, ratio: 2.441 },
  { r: 30, ratio: 2.856 },
] as const;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function ZiliaofenxiRatioCagrLab({
  mode = "both",
}: {
  mode?: "share-diff" | "cagr" | "both";
} = {}) {
  const [tab, setTab] = useState<"ratio-diff" | "cagr">(
    mode === "cagr" ? "cagr" : "ratio-diff",
  );
  const activeTab =
    mode === "share-diff" ? "ratio-diff" : mode === "cagr" ? "cagr" : tab;

  // 两期比重差交互参数
  const [sharePct, setSharePct] = useState(40); // 现期比重 A/B (%)
  const [aPct, setAPct] = useState(18); // 部分增速 a (%)
  const [bPct, setBPct] = useState(10); // 整体增速 b (%)

  // 年均增长率格尺参数（n = 4）
  const [endVal, setEndVal] = useState(182);
  const [baseVal, setBaseVal] = useState(100);

  const diffAB = aPct - bPct;
  const denomFactor = 1 + aPct / 100;
  const scaleFactor = (sharePct / 100) / Math.max(0.01, denomFactor);
  const exactPP = scaleFactor * diffAB;
  const absBound = Math.abs(diffAB);
  const absExact = Math.abs(exactPP);
  const breaksBound = aPct < 0 && scaleFactor >= 1 && absBound > 0;

  // 比重差标尺图坐标计算
  const rulerMax = Math.max(12, absBound, absExact) * 1.25;
  const barLeft = 64;
  const barRight = 528;
  const barSpan = barRight - barLeft;
  const xOf = (val: number) =>
    barLeft + clamp(val / Math.max(0.1, rulerMax), 0, 1) * barSpan;
  const xBound = xOf(absBound);
  const xExact = xOf(absExact);

  // 年均格尺计算
  const ratioN4 = clamp(endVal / Math.max(1, baseVal), 1.05, 3.1);
  const exactCagrPct = (Math.pow(ratioN4, 0.25) - 1) * 100;
  const linearEstPct = ((ratioN4 - 1) / 4) * 100;
  const overEstGap = linearEstPct - exactCagrPct;
  const plotLinearX = Math.min(33.5, linearEstPct);
  const plotExactX = Math.min(33.5, exactCagrPct);

  const handleDragRatio = (point: [number, number]) => {
    const nextRatio = clamp(point[1], 1.05, 3.1);
    const nextEnd = clamp(Math.round(baseVal * nextRatio), 55, 620);
    setEndVal(nextEnd);
  };

  return (
    <section
      data-visual-lab="zlx-ratio-cagr-lab"
      className="riso-card p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            {activeTab === "ratio-diff" ? (
              <Calculator className="size-3.5" aria-hidden />
            ) : (
              <Ruler className="size-3.5" aria-hidden />
            )}
            {mode === "share-diff"
              ? "交互教具 · 两期比重差滑杆与上界标尺"
              : mode === "cagr"
                ? "交互教具 · 年均增长率 Mafs 复利曲线与格尺"
                : "交互教具 · 两期比重差与年均格尺实验室"}
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            {activeTab === "ratio-diff"
              ? "两期比重差：定升降 + 秒杀上界 < |a − b| pp"
              : "年均增长率格尺法（n = 4 复利曲线 vs 线性近似）"}
          </h3>
        </div>

        {mode === "both" ? (
          <div className="inline-flex rounded-full border-2 border-line-strong bg-surface-2 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setTab("ratio-diff")}
              className={cn(
                "min-h-[44px] rounded-full px-3.5 py-1 font-bold transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                activeTab === "ratio-diff"
                  ? "bg-riso-butter text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              两期比重差
            </button>
            <button
              type="button"
              onClick={() => setTab("cagr")}
              className={cn(
                "min-h-[44px] rounded-full px-3.5 py-1 font-bold transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                activeTab === "cagr"
                  ? "bg-riso-mint text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              年均格尺法
            </button>
          </div>
        ) : null}
      </div>

      {activeTab === "ratio-diff" ? (
        <div className="space-y-4">
          {/* 快捷对比预设 */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-2xs text-subtle">对比场景：</span>
            <button
              type="button"
              onClick={() => {
                setSharePct(40);
                setAPct(18);
                setBPct(10);
              }}
              className={cn(
                "riso-pill tap-control min-h-[44px] px-3 py-1 text-xs font-bold",
                sharePct === 40 && aPct === 18 && bPct === 10
                  ? "bg-riso-mint text-riso-ink"
                  : "bg-surface text-ink hover:bg-surface-2",
              )}
            >
              常规正增速（必 &lt; |a−b|）
            </button>
            <button
              type="button"
              onClick={() => {
                setSharePct(80);
                setAPct(-25);
                setBPct(5);
              }}
              className={cn(
                "riso-pill tap-control min-h-[44px] px-3 py-1 text-xs font-bold",
                aPct < 0 && sharePct === 80
                  ? "bg-riso-coral text-riso-ink"
                  : "bg-surface text-ink hover:bg-surface-2",
              )}
            >
              ⚠ 负增速破界演示（a = −25%）
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="riso-card-sm space-y-1.5 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-subtle">现期比重 A/B</span>
                <span className="font-mono font-bold num text-ink">{sharePct}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={95}
                value={sharePct}
                onChange={(e) => setSharePct(Number(e.target.value))}
                className="w-full accent-accent"
              />
            </label>
            <label className="riso-card-sm space-y-1.5 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-subtle">部分增速 a</span>
                <span className="font-mono font-bold num text-accent">{aPct}%</span>
              </div>
              <input
                type="range"
                min={-30}
                max={60}
                value={aPct}
                onChange={(e) => setAPct(Number(e.target.value))}
                className="w-full accent-accent"
              />
            </label>
            <label className="riso-card-sm space-y-1.5 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-subtle">整体增速 b</span>
                <span className="font-mono font-bold num text-mark">{bPct}%</span>
              </div>
              <input
                type="range"
                min={-30}
                max={60}
                value={bPct}
                onChange={(e) => setBPct(Number(e.target.value))}
                className="w-full accent-accent"
              />
            </label>
          </div>

          {/* 紧凑上界标尺图 */}
          <div className="riso-card-sm bg-surface-2 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
              <span className="font-bold text-ink">
                比重变化 |Δ比重| 与 |a − b| 上界标尺
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border border-line-strong px-2 py-0.5 font-mono num font-bold",
                  breaksBound
                    ? "bg-riso-coral text-riso-ink"
                    : aPct < 0
                      ? "bg-riso-butter text-riso-ink"
                      : "bg-riso-mint text-riso-ink",
                )}
              >
                {aPct < 0 ? <AlertTriangle className="size-3" aria-hidden /> : null}
                缩放系数 (A/B)÷(1+a) = {scaleFactor.toFixed(2)}
                {breaksBound ? "（已突破上界！）" : aPct < 0 ? "（分母 < 1 预警）" : " < 1"}
              </span>
            </div>

            <div className="aspect-[560/132] w-full rounded-control border border-line bg-surface touch-pan-y">
              <svg
                viewBox="0 0 560 132"
                role="img"
                aria-label="两期比重差与上界标尺对比图"
                className="h-full w-full"
              >
                {/* 轴线 */}
                <line
                  x1={barLeft}
                  y1={86}
                  x2={barRight}
                  y2={86}
                  stroke="var(--line-strong)"
                  strokeWidth="1.8"
                />
                {/* 0% 起点 */}
                <line x1={barLeft} y1={32} x2={barLeft} y2={92} stroke="var(--line-strong)" strokeWidth="1.8" />
                <text x={barLeft} y={108} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--ink)">
                  0
                </text>
                <text x={barRight} y={108} textAnchor="middle" fontSize="10.5" fill="var(--subtle)">
                  {rulerMax.toFixed(0)} pp
                </text>

                {/* 安全区背景 */}
                <rect
                  x={barLeft}
                  y={42}
                  width={Math.max(0, xBound - barLeft)}
                  height={34}
                  rx="4"
                  fill="var(--riso-mint)"
                  fillOpacity="0.22"
                />

                {/* 实际 |Δ比重| 柱条 */}
                <rect
                  x={barLeft}
                  y={48}
                  width={Math.max(2, xExact - barLeft)}
                  height={22}
                  rx="4"
                  fill={
                    breaksBound
                      ? "var(--riso-coral)"
                      : diffAB >= 0
                        ? "var(--mark)"
                        : "var(--accent)"
                  }
                  stroke="var(--line-strong)"
                  strokeWidth="1.4"
                />

                {/* 实际值标注（放在柱条内左侧或右侧空白处，避免与虚线上界交叉） */}
                <text
                  x={xExact - barLeft >= 82 ? barLeft + 12 : xExact + 8}
                  y={63}
                  textAnchor="start"
                  fontSize="10.5"
                  fontWeight="700"
                  fill={
                    xExact - barLeft >= 82
                      ? breaksBound
                        ? "var(--riso-ink)"
                        : "var(--accent-ink)"
                      : "var(--ink)"
                  }
                >
                  {absExact.toFixed(2)} pp
                </text>

                {/* |a - b| 虚线上界标线 */}
                <line
                  x1={xBound}
                  y1={24}
                  x2={xBound}
                  y2={94}
                  stroke="var(--warning)"
                  strokeWidth="2.4"
                  strokeDasharray="5 3"
                />
                <rect
                  x={Math.min(barRight - 84, Math.max(barLeft, xBound - 44))}
                  y={8}
                  width="88"
                  height="20"
                  rx="5"
                  fill="var(--riso-butter)"
                  stroke="var(--line-strong)"
                  strokeWidth="1.1"
                />
                <text
                  x={Math.min(barRight - 40, Math.max(barLeft + 44, xBound))}
                  y={22}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="var(--riso-ink)"
                >
                  |a−b| = {absBound.toFixed(1)}
                </text>

                {/* 底部说明 */}
                <text x="280" y="123" textAnchor="middle" fontSize="10.5" fill={breaksBound ? "var(--negative)" : "var(--muted)"}>
                  {breaksBound
                    ? "柱条已越过 |a−b| 虚线！因 a < 0 致分母 1+a < 1，此时不能直接秒选“小于 |a−b|”"
                    : aPct < 0
                      ? "注意：a < 0 使分母 1+a = " + denomFactor.toFixed(2) + " < 1，现期比重偏大时可能破界"
                      : "a ≥ 0 时分母 1+a ≥ 1，实际变化量严格落在 |a−b| 虚线左侧"}
                </text>
              </svg>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            <div className="riso-card-sm bg-surface-2 p-3.5">
              <p className="text-2xs text-subtle">① 趋势秒判（比 a 与 b）</p>
              <p className="mt-1 font-display text-base font-bold text-ink">
                {diffAB > 0 ? "比重上升 ↑" : diffAB < 0 ? "比重下降 ↓" : "比重不变 —"}
              </p>
              <p className="mt-0.5 font-mono text-2xs num text-muted">
                a − b = {diffAB > 0 ? `+${diffAB}` : diffAB} pp
              </p>
            </div>
            <div
              className={cn(
                "riso-card-sm p-3.5",
                aPct < 0 ? "bg-riso-coral/25 border-negative" : "bg-surface-2",
              )}
            >
              <p className="text-2xs text-subtle">② 绝对值上界（当 a ≥ 0）</p>
              <p className="mt-1 font-mono text-base font-bold num text-ink">
                {aPct >= 0
                  ? `< ${absBound.toFixed(1)} 个百分点`
                  : `分母 1+a = ${denomFactor.toFixed(2)} < 1`}
              </p>
              <p className="mt-0.5 text-2xs text-muted">
                {aPct >= 0
                  ? "因 A/B < 1 且 1+a ≥ 1，必小于 |a−b|"
                  : "a < 0 且 A/B 较大时可能突破 |a−b|！"}
              </p>
            </div>
            <div className="riso-card-active p-3.5 text-today-ink">
              <p className="text-2xs text-today-muted">③ 精确结果</p>
              <p className="mt-1 font-mono text-lg font-bold num text-today-ink">
                {exactPP >= 0 ? "+" : ""}
                {exactPP.toFixed(2)} pp
              </p>
              <p className="mt-0.5 font-mono text-2xs num text-today-muted">
                {sharePct}% × ({diffAB}%) ÷ {denomFactor.toFixed(2)}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="riso-card-sm space-y-1.5 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-subtle">基期量 A（第 0 年）</span>
                <span className="font-mono font-bold num text-ink">{baseVal}</span>
              </div>
              <input
                type="range"
                min={50}
                max={200}
                value={baseVal}
                onChange={(e) => setBaseVal(Number(e.target.value))}
                className="w-full accent-accent"
              />
            </label>
            <label className="riso-card-sm space-y-1.5 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-subtle">末期量 B（4 年后）</span>
                <span className="font-mono font-bold num text-accent">{endVal}</span>
              </div>
              <input
                type="range"
                min={55}
                max={620}
                value={endVal}
                onChange={(e) => setEndVal(Number(e.target.value))}
                className="w-full accent-accent"
              />
            </label>
          </div>

          <div className="riso-card-sm bg-surface-2 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono font-bold num text-ink">
                末/基 = {endVal} ÷ {baseVal} = {ratioN4.toFixed(3)}
              </span>
              <span className="font-mono text-2xs num text-muted">
                真实年均 r ={" "}
                <strong className="text-accent">{exactCagrPct.toFixed(2)}%</strong>
                {" · "}线性估大 ={" "}
                <strong className="text-mark">{linearEstPct.toFixed(1)}%</strong>
                {" · "}偏大{" "}
                <strong className="text-negative">+{overEstGap.toFixed(2)} pp</strong>
              </span>
            </div>

            {/* Mafs 复利曲线 vs 线性近似直线 */}
            <div className="kg-mafs-host space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-subtle">
                <span>上下拖动左侧圆点（y = 末/基 检索线），直观对比两条曲线交点</span>
                <span className="font-mono">
                  <span className="text-accent font-bold">― 真实 y=(1+r)⁴</span>
                  {"  "}
                  <span className="text-mark font-bold">╌ 线性 y=1+4r</span>
                </span>
              </div>
              <Mafs
                height={275}
                pan={false}
                zoom={false}
                preserveAspectRatio={false}
                viewBox={{ x: [-2.4, 35.5], y: [0.64, 3.3] }}
              >
                <Coordinates.Cartesian
                  subdivisions={false}
                  xAxis={{ lines: 5, labels: false }}
                  yAxis={{
                    lines: 0.5,
                    labels: (n) => (n >= 1.4 && n <= 3.1 ? n.toFixed(1) : ""),
                  }}
                />
                {/* 显式 y=1.0 起点标签（左移避开底部 0% 刻度） */}
                <Text x={-1.45} y={1.04} size={9.5} color="var(--subtle)">
                  1.0
                </Text>
                {/* 显式 x 轴底部刻度（因 viewBox.y 不包含 y=0） */}
                {[0, 5, 10, 15, 20, 25, 30].map((tick) => (
                  <Text key={tick} x={tick} y={0.76} size={9.5} color="var(--subtle)">
                    {`${tick}%`}
                  </Text>
                ))}

                {/* 真实复利曲线 y = (1 + r)^4 */}
                <Plot.OfX
                  y={(x) => Math.pow(1 + Math.max(0, x) / 100, 4)}
                  color="var(--accent)"
                  weight={3}
                  domain={[0, 33]}
                />

                {/* 线性近似直线 y = 1 + 4r */}
                <Plot.OfX
                  y={(x) => 1 + (4 * Math.max(0, x)) / 100}
                  color="var(--mark)"
                  weight={2.2}
                  style="dashed"
                  domain={[0, 35]}
                />

                {/* 6 个必背锚点 */}
                {CAGR_RULER_N4.map((m) => (
                  <Point
                    key={m.r}
                    x={m.r}
                    y={m.ratio}
                    color={
                      Math.abs(exactCagrPct - m.r) <= 2.5
                        ? "var(--warning)"
                        : "var(--accent)"
                    }
                  />
                ))}

                {/* 水平检索线 y = 末/基 */}
                <Line.Segment
                  point1={[0, ratioN4]}
                  point2={[34, ratioN4]}
                  color="var(--warning)"
                  weight={1.8}
                  style="dashed"
                />

                {/* 真实交点垂线 */}
                <Line.Segment
                  point1={[plotExactX, ratioN4]}
                  point2={[plotExactX, 1]}
                  color="var(--accent)"
                  weight={2}
                  style="dashed"
                />
                {/* 线性交点垂线 */}
                <Line.Segment
                  point1={[plotLinearX, ratioN4]}
                  point2={[plotLinearX, 1]}
                  color="var(--mark)"
                  weight={1.8}
                  style="dashed"
                />
                {/* 估大误差高亮横段 */}
                <Line.Segment
                  point1={[plotExactX, ratioN4]}
                  point2={[plotLinearX, ratioN4]}
                  color="var(--negative)"
                  weight={4}
                />

                <Point x={plotExactX} y={ratioN4} color="var(--accent)" />
                <Point x={plotLinearX} y={ratioN4} color="var(--mark)" />

                <Text
                  x={Math.min(28.5, Math.max(7.5, plotLinearX + 1.4))}
                  y={Math.max(1.26, ratioN4 - 0.28)}
                  size={10.5}
                  color="var(--negative)"
                >
                  {`估大 +${overEstGap.toFixed(1)}pp`}
                </Text>

                <Text
                  x={Math.min(31, Math.max(4, plotExactX))}
                  y={ratioN4 >= 1.38 ? 1.06 : Math.min(3.08, ratioN4 + 0.24)}
                  size={10}
                  color="var(--accent)"
                >
                  {`r=${exactCagrPct.toFixed(1)}%`}
                </Text>

                {/* 可拖动检索线手柄 */}
                <MovablePoint
                  point={[0, ratioN4]}
                  constrain={([, y]) => [0, clamp(y, 1.05, 3.1)]}
                  onMove={handleDragRatio}
                  color="var(--warning)"
                />
              </Mafs>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {CAGR_RULER_N4.map((mark) => {
                const nearest = Math.abs(exactCagrPct - mark.r) <= 2.5;
                return (
                  <button
                    key={mark.r}
                    type="button"
                    onClick={() =>
                      setEndVal(Math.round(baseVal * mark.ratio))
                    }
                    className={cn(
                      "min-h-[44px] rounded-control border-[1.5px] p-2 text-center font-mono num transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                      nearest
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                        : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                    )}
                  >
                    <div className="text-xs">r = {mark.r}%</div>
                    <div className="mt-0.5 text-2xs">{mark.ratio}</div>
                  </button>
                );
              })}
            </div>
            <p className="text-2xs text-muted">
              考场速算：点击上方任一锚点快速卡位；因复利曲线永远在直线之上，同一「末/基」下真实 r 一定比 (末/基−1)/4 小，且增速越高偏大越多！
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
