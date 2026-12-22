"use client";

import { useState } from "react";
import { Calculator, Ruler } from "lucide-react";
import { cn } from "@/lib/cn";

export type ZlxExtraVisualLabKind = "zlx-ratio-cagr-lab";

const CAGR_RULER_N4 = [
  { r: 5, ratio: 1.216 },
  { r: 10, ratio: 1.464 },
  { r: 15, ratio: 1.749 },
  { r: 20, ratio: 2.074 },
  { r: 25, ratio: 2.441 },
  { r: 30, ratio: 2.856 },
] as const;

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
  const exactPP = (sharePct / 100) * (diffAB / (1 + aPct / 100));
  const absBound = Math.abs(diffAB);

  const ratioN4 = endVal / Math.max(1, baseVal);
  const exactCagrPct = (Math.pow(ratioN4, 0.25) - 1) * 100;
  const linearEstPct = ((ratioN4 - 1) / 4) * 100;

  return (
    <section className="riso-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            {activeTab === "ratio-diff" ? (
              <Calculator className="size-3.5" aria-hidden />
            ) : (
              <Ruler className="size-3.5" aria-hidden />
            )}
            {mode === "share-diff"
              ? "交互教具 · 两期比重差滑杆实验室"
              : mode === "cagr"
                ? "交互教具 · 年均增长率格尺法实验室"
                : "交互教具 · 两期比重差与年均格尺实验室"}
          </span>
          <h3 className="mt-2 font-display text-lg font-bold text-ink">
            {activeTab === "ratio-diff"
              ? "两期比重差：定升降 + 秒杀上界 < |a − b| pp"
              : "年均增长率格尺法（n = 4 必背锚点定位）"}
          </h3>
        </div>

        {mode === "both" ? (
          <div className="inline-flex rounded-full border-2 border-line-strong bg-surface-2 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setTab("ratio-diff")}
              className={cn(
                "rounded-full px-3 py-1 font-bold",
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
                "rounded-full px-3 py-1 font-bold",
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
            <div className="riso-card-sm bg-surface-2 p-3.5">
              <p className="text-2xs text-subtle">② 绝对值上界（当 a ≥ 0）</p>
              <p className="mt-1 font-mono text-base font-bold num text-ink">
                {aPct >= 0
                  ? `< ${absBound.toFixed(1)} 个百分点`
                  : "负增速时须核分母 1+a < 1"}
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
                {sharePct}% × ({diffAB}%) ÷ {(1 + aPct / 100).toFixed(2)}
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
                min={105}
                max={400}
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
                线性估大 (末/基−1)/4 = {linearEstPct.toFixed(1)}% · 真实年均 r ={" "}
                <strong className="text-accent">{exactCagrPct.toFixed(2)}%</strong>
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {CAGR_RULER_N4.map((mark) => {
                const nearest =
                  Math.abs(exactCagrPct - mark.r) <= 2.5;
                return (
                  <div
                    key={mark.r}
                    className={cn(
                      "rounded-control border-[1.5px] p-2 text-center font-mono num",
                      nearest
                        ? "border-line-strong bg-riso-butter font-bold text-riso-ink shadow-control"
                        : "border-line bg-surface text-muted",
                    )}
                  >
                    <div className="text-xs">r = {mark.r}%</div>
                    <div className="mt-0.5 text-2xs">{mark.ratio}</div>
                  </div>
                );
              })}
            </div>
            <p className="text-2xs text-muted">
              考场速算：先算末/基，直接卡进 n=4 格尺（1.216 → 5%，1.46 → 10%，1.75 → 15%，2.07 → 20%），绝不硬开四次方！
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
