"use client";

import { useId, useMemo, useState } from "react";
import { CheckCircle2, PieChart, RotateCcw, Sparkles } from "lucide-react";
import { cn } from "@/lib/cn";

// ============================================================================
// 2.3.1 拆分法「切大块 + 买包子」分步沙盒
// 严禁复用同课盲测池原题数字（157/354、117/856、467/494、256/7342、344/5122）
// ============================================================================

interface SplitPreset {
  id: string;
  label: string;
  tag: string;
  a: number;
  b: number;
  recommendedAnchors: readonly number[];
  story: string;
}

const SPLIT_PRESETS: readonly SplitPreset[] = [
  {
    id: "half-band",
    label: "186 ÷ 412（50% 附近）",
    tag: "一半附近",
    a: 186,
    b: 412,
    recommendedAnchors: [50],
    story: "分子在分母一半左右：先切走 50%（206），差 −20；再看 20 能买几个 4.12 元的包子！",
  },
  {
    id: "quarter-band",
    label: "219 ÷ 764（25%/30% 中间档）",
    tag: "中间档示范",
    a: 219,
    b: 764,
    recommendedAnchors: [25, 30],
    story: "不在 50%/100% 附近也能拆！试着分别点「切 25%」和「切 30%」，看两条路怎么算出同一个答案。",
  },
  {
    id: "full-band",
    label: "582 ÷ 615（接近 100%）",
    tag: "近 100%",
    a: 582,
    b: 615,
    recommendedAnchors: [100],
    story: "分子紧贴分母：先切 100%（615），少 33；算 33 能买几个 6.15 元的包子，用 100% 往下减！",
  },
  {
    id: "high-band",
    label: "298 ÷ 412（70%~75% 偏大档）",
    tag: "偏大档",
    a: 298,
    b: 412,
    recommendedAnchors: [75, 70],
    story: "分子占分母七成多：可以直接切 75%（分母×3/4 = 309）往下减，也能切 70%（50%+20% = 288.4）往上加！",
  },
  {
    id: "small-band",
    label: "223 ÷ 10641（小占比直接买）",
    tag: "小分子直接买",
    a: 223,
    b: 10641,
    recommendedAnchors: [0],
    story: "3位÷5位、分子不到 10%：不用切大块（选 0%），分母左移两位直接得 1 个包子 106.4 元，一眼买 2.1 个！",
  },
];

const ANCHOR_OPTIONS = [
  { pct: 0, label: "0%（直接买）", how: "不切大块" },
  { pct: 10, label: "10%", how: "分母÷10" },
  { pct: 20, label: "20%", how: "分母÷5" },
  { pct: 25, label: "25%", how: "分母÷4" },
  { pct: 30, label: "30%", how: "10%×3" },
  { pct: 50, label: "50%", how: "分母÷2" },
  { pct: 70, label: "70%", how: "50%+20%" },
  { pct: 75, label: "75%", how: "50%+25%" },
  { pct: 100, label: "100%", how: "分母本身" },
] as const;

function fmtNum(v: number, digits = 2): string {
  const s = v.toFixed(digits);
  return s.replace(/\.00$/u, "").replace(/(\.\d)0$/u, "$1");
}

function describeFractionalBaozi(deltaBaozi: number): string {
  const abs = Math.abs(deltaBaozi);
  if (abs < 0.04) return "几乎刚好整包，不用再微调！";
  const dir = deltaBaozi > 0 ? "多出" : "还差";
  const fracHint =
    abs >= 0.43 && abs <= 0.57
      ? "大约半个包子（0.5）"
      : abs >= 0.28 && abs <= 0.38
        ? "大约三分之一个包子（0.33）"
        : abs >= 0.2 && abs <= 0.28
          ? "大约四分之一个包子（0.25）"
          : `约 ${abs.toFixed(2)} 个包子`;
  return `比整包${dir} ${fracHint}`;
}

export function ZiliaofenxiSplitBaoziLab() {
  const sliderId = useId();
  const [presetIdx, setPresetIdx] = useState(0);
  const [anchorPct, setAnchorPct] = useState<number>(
    SPLIT_PRESETS[0].recommendedAnchors[0],
  );
  const [wholeBaozi, setWholeBaozi] = useState<number>(5);

  const preset = SPLIT_PRESETS[presetIdx] ?? SPLIT_PRESETS[0];

  const handleSelectPreset = (idx: number) => {
    const next = SPLIT_PRESETS[idx] ?? SPLIT_PRESETS[0];
    const nextAnchor = next.recommendedAnchors[0] ?? 50;
    const nextAnchorVal = (next.b * nextAnchor) / 100;
    const nextUnit = next.b / 100;
    const nextNearest = Math.min(
      12,
      Math.max(0, Math.round(Math.abs(next.a - nextAnchorVal) / nextUnit)),
    );
    setPresetIdx(idx);
    setAnchorPct(nextAnchor);
    setWholeBaozi(nextNearest);
  };

  const handleSelectAnchor = (pct: number) => {
    const nextAnchorVal = (preset.b * pct) / 100;
    const unit = preset.b / 100;
    const nearest = Math.min(
      12,
      Math.max(0, Math.round(Math.abs(preset.a - nextAnchorVal) / unit)),
    );
    setAnchorPct(pct);
    setWholeBaozi(nearest);
  };

  const calc = useMemo(() => {
    const exactPct = (preset.a / preset.b) * 100;
    const anchorVal = (preset.b * anchorPct) / 100;
    const rem = preset.a - anchorVal; // >0 需要往上加，<0 需要往下减
    const absRem = Math.abs(rem);
    const sign: 1 | -1 = rem >= 0 ? 1 : -1;
    const baoziUnit = preset.b / 100;
    const exactBaozi = absRem / baoziUnit;
    const nearestWhole = Math.min(12, Math.max(0, Math.round(exactBaozi)));
    const remPct = Math.abs(exactPct - anchorPct);

    const isAnchorGood = remPct <= 8.5;
    const isRecommended = preset.recommendedAnchors.includes(anchorPct);

    const chosenCost = wholeBaozi * baoziUnit;
    const diffMoney = absRem - chosenCost; // >0 还没买够，<0 买超了
    const diffBaozi = diffMoney / baoziUnit;
    const userWholePct = anchorPct + sign * wholeBaozi;
    const mentalAdjustedPct =
      anchorPct + sign * (wholeBaozi + Number(diffBaozi.toFixed(2)));

    // 比例条可视化宽度（按 0% ~ 100% 映射）
    const targetBarPct = Math.min(100, Math.max(0, exactPct));
    const anchorBarPct = Math.min(100, Math.max(0, anchorPct));
    const gapStartPct = Math.min(targetBarPct, anchorBarPct);
    const gapWidthPct = Math.abs(targetBarPct - anchorBarPct);

    return {
      exactPct,
      anchorVal,
      rem,
      absRem,
      sign,
      baoziUnit,
      exactBaozi,
      nearestWhole,
      remPct,
      isAnchorGood,
      isRecommended,
      chosenCost,
      diffMoney,
      diffBaozi,
      userWholePct,
      mentalAdjustedPct,
      targetBarPct,
      anchorBarPct,
      gapStartPct,
      gapWidthPct,
    };
  }, [preset, anchorPct, wholeBaozi]);

  const signChar = calc.sign >= 0 ? "+" : "−";
  const baoziCountVisual = Math.min(10, wholeBaozi);

  return (
    <section
      data-visual-lab="zlx-split-baozi-lab"
      className="riso-sheet space-y-3.5 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <PieChart className="size-4 shrink-0 text-accent" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 拆分法「切大块 + 买包子」分步沙盒
          </h3>
        </div>
        <span className="font-mono text-2xs text-subtle">
          动手换刀切锚点，亲眼看清「先凑整包、再估余头」
        </span>
      </div>

      {/* 预设切换 */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="拆分法典型算式">
        {SPLIT_PRESETS.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={presetIdx === idx}
            onClick={() => handleSelectPreset(idx)}
            className={cn(
              "inline-flex min-h-[44px] items-center gap-1.5 rounded-control border px-2.5 py-1.5 text-2xs transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              presetIdx === idx
                ? "border-accent bg-accent-soft font-semibold text-accent"
                : "border-line bg-surface-2 text-muted hover:text-ink",
            )}
          >
            <span className="font-mono num">{item.label}</span>
          </button>
        ))}
      </div>

      {/* 当前题场景一句话 */}
      <p className="rounded-control border border-line bg-surface-2/60 px-3 py-2 text-xs leading-relaxed text-muted">
        <span className="font-semibold text-ink">本例思路：</span>
        {preset.story}
      </p>

      {/* 步骤 1：选第一刀切哪块锚点 */}
      <div className="space-y-2 rounded-control border border-line bg-surface-2/45 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-ink">
            第一步 · 选第一刀切走的大块（目标：让余数越小越好！）
          </p>
          <span
            className={cn(
              "rounded border px-2 py-0.5 font-mono text-2xs font-semibold num",
              calc.isAnchorGood
                ? "border-positive/40 bg-positive-soft text-positive"
                : "border-warning/40 bg-warning-soft text-warning",
            )}
          >
            {calc.isAnchorGood
              ? `余数仅 ${calc.remPct.toFixed(1)}% · 极好心算`
              : `余数达 ${calc.remPct.toFixed(1)}% · 建议换更近的大块`}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="选择第一刀锚点百分比">
          {ANCHOR_OPTIONS.map((opt) => {
            const active = anchorPct === opt.pct;
            const rec = preset.recommendedAnchors.includes(opt.pct);
            return (
              <button
                key={opt.pct}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectAnchor(opt.pct)}
                className={cn(
                  "inline-flex min-h-[44px] flex-col items-center justify-center rounded-control border px-2.5 py-1 text-2xs transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  active
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : rec
                      ? "border-positive/50 bg-positive-soft/70 font-medium text-positive hover:bg-positive-soft"
                      : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                <span className="font-mono num">
                  {opt.label}
                  {rec ? " ★" : ""}
                </span>
                <span className="text-[10px] opacity-80">{opt.how}</span>
              </button>
            );
          })}
        </div>

        {/* 切蛋糕可视化比例条 */}
        <div className="space-y-1.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-2xs num">
            <span className="text-muted">
              整个分母（100%）= <strong className="text-ink">{preset.b}</strong>
            </span>
            <span className="text-muted">
              切下 {anchorPct}% = <strong className="text-ink">{fmtNum(calc.anchorVal)}</strong>
              {" ｜ "}
              目标分子 = <strong className="text-accent">{preset.a}</strong>
              {" ｜ "}
              余数 ={" "}
              <strong className={calc.sign >= 0 ? "text-positive" : "text-negative"}>
                {signChar}
                {fmtNum(calc.absRem)}
              </strong>
            </span>
          </div>

          <div
            className="relative h-9 w-full overflow-hidden rounded-control border-[1.5px] border-line-strong bg-surface"
            role="img"
            aria-label={`占比拆解条：整个分母 ${preset.b}，切下 ${anchorPct}% 对应 ${fmtNum(calc.anchorVal)}，分子 ${preset.a} 与锚点相差 ${signChar}${fmtNum(calc.absRem)}`}
          >
            {/* 切下的大块底色 */}
            {calc.anchorBarPct > 0 ? (
              <div
                className="absolute inset-y-0 left-0 border-r-2 border-line-strong bg-riso-mint/45 motion-safe:transition-[width] motion-safe:duration-300 motion-reduce:transition-none"
                style={{ width: `${calc.anchorBarPct}%` }}
              />
            ) : null}

            {/* 余数差额段（正为补齐，负为扣减） */}
            {calc.gapWidthPct > 0.2 ? (
              <div
                className={cn(
                  "absolute inset-y-0 motion-safe:transition-[left,width] motion-safe:duration-300 motion-reduce:transition-none",
                  calc.sign >= 0 ? "bg-riso-butter/75" : "bg-riso-coral/65",
                )}
                style={{
                  left: `${calc.gapStartPct}%`,
                  width: `${Math.max(1.2, calc.gapWidthPct)}%`,
                }}
              />
            ) : null}

            {/* 目标分子位置竖线 */}
            <div
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-accent motion-safe:transition-[left] motion-safe:duration-300 motion-reduce:transition-none"
              style={{ left: `${calc.targetBarPct}%` }}
            />

            {/* 标尺刻度文字 */}
            <div className="pointer-events-none relative z-10 flex h-full items-center justify-between px-2.5 font-mono text-2xs font-semibold num text-ink">
              <span>0%</span>
              <span>
                {anchorPct}%（{fmtNum(calc.anchorVal)}）{signChar} 零头 {fmtNum(calc.absRem)}
              </span>
              <span>100%</span>
            </div>
          </div>

          {!calc.isAnchorGood ? (
            <p className="text-2xs text-warning">
              提示：当前切 {anchorPct}% 剩下的零头高达{" "}
              <span className="font-mono font-semibold num">{fmtNum(calc.absRem)}</span>（占{" "}
              <span className="font-mono font-semibold num">{calc.remPct.toFixed(1)}%</span>
              ），心算要买超过 8 个包子容易累。试着点击带 ★ 的推荐锚点，零头会瞬间压小！
            </p>
          ) : null}
        </div>
      </div>

      {/* 步骤 2：余数凑整包互动 */}
      <div className="space-y-2.5 rounded-control border-[1.5px] border-line-strong bg-surface p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-ink">
              第二步 · 零头买包子（分母左移两位：1 个包子 ={" "}
              <span className="font-mono text-accent num">{fmtNum(calc.baoziUnit)}</span>）
            </p>
            <p className="mt-0.5 text-2xs text-muted">
              现在手里有零头{" "}
              <strong className="font-mono text-ink num">{fmtNum(calc.absRem)}</strong>
              ，试着增减整包个数，找到离它最近的整倍数再微调！
            </p>
          </div>
          <button
            type="button"
            onClick={() => setWholeBaozi(calc.nearestWhole)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-line-strong bg-surface-2 px-3 py-1.5 text-2xs font-semibold text-ink hover:bg-riso-butter/50 transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <Sparkles className="size-3.5 text-accent" aria-hidden="true" />
            自动凑最近整包（{calc.nearestWhole} 个）
          </button>
        </div>

        {/* 步进按钮 + 原生 range 滑块 */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              aria-label="减少 1 个包子"
              disabled={wholeBaozi <= 0}
              onClick={() => setWholeBaozi((v) => Math.max(0, v - 1))}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-control border border-line-strong bg-surface-2 font-mono text-base font-bold text-ink disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              −
            </button>
            <span className="min-w-[84px] text-center font-mono text-sm font-bold num text-ink">
              {wholeBaozi} 个包子
            </span>
            <button
              type="button"
              aria-label="增加 1 个包子"
              disabled={wholeBaozi >= 12}
              onClick={() => setWholeBaozi((v) => Math.min(12, v + 1))}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-control border border-line-strong bg-surface-2 font-mono text-base font-bold text-ink disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              +
            </button>
          </div>

          <div className="min-w-[180px] flex-1 space-y-1">
            <label htmlFor={sliderId} className="sr-only">
              尝试整包个数
            </label>
            <input
              id={sliderId}
              type="range"
              min={0}
              max={12}
              step={1}
              value={wholeBaozi}
              aria-valuetext={`${wholeBaozi} 个包子，合计 ${fmtNum(calc.chosenCost)}`}
              onChange={(e) => setWholeBaozi(Number(e.target.value))}
              className="h-10 w-full cursor-pointer accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            />
          </div>
        </div>

        {/* 包子直观队列 + 价格对照 */}
        <div
          aria-live="polite"
          className="rounded-control border border-line bg-surface-2/55 p-3 space-y-2"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {baoziCountVisual === 0 ? (
              <span className="text-2xs text-subtle">（当前选 0 个包子，试着点击 + 凑近零头）</span>
            ) : (
              Array.from({ length: baoziCountVisual }).map((_, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center rounded-full border border-line-strong bg-riso-butter px-2 py-0.5 font-mono text-2xs font-bold num text-riso-ink"
                >
                  1% · {fmtNum(calc.baoziUnit)}
                </span>
              ))
            )}
            {wholeBaozi > 10 ? (
              <span className="font-mono text-2xs font-semibold num text-muted">
                + 另 {wholeBaozi - 10} 个
              </span>
            ) : null}
          </div>

          <div className="grid gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-control border border-line bg-surface p-2.5">
              <p className="text-2xs text-subtle">整包总价 vs 实际余数</p>
              <p className="mt-1 font-mono font-semibold num text-ink">
                {wholeBaozi} × {fmtNum(calc.baoziUnit)} ={" "}
                <span className="text-accent">{fmtNum(calc.chosenCost)}</span>
                <span className="text-subtle"> （实际余数 {fmtNum(calc.absRem)}）</span>
              </p>
            </div>
            <div className="rounded-control border border-line bg-surface p-2.5">
              <p className="text-2xs text-subtle">一眼微调口算读数</p>
              <p className="mt-1 font-medium text-ink">
                {Math.abs(calc.diffBaozi) > 0.65 ? (
                  <span className="text-warning">
                    还没凑到最近整包！差额 {fmtNum(Math.abs(calc.diffMoney))}，试试调成{" "}
                    <strong className="font-mono num">{calc.nearestWhole} 个</strong>
                  </span>
                ) : (
                  <span className="text-positive">
                    {describeFractionalBaozi(calc.diffBaozi)} → 约{" "}
                    <strong className="font-mono num">{calc.exactBaozi.toFixed(2)} 个</strong>（
                    {calc.exactBaozi.toFixed(1)}%）
                  </span>
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 底部两步拼装汇总卡 */}
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-control border border-line bg-surface-2/40 p-3 sm:col-span-2">
          <p className="text-2xs text-subtle">两步拼回完整心算式</p>
          <p className="mt-1 font-mono text-sm font-bold num text-ink">
            {preset.a} ÷ {preset.b} = {anchorPct}% {signChar} {calc.exactBaozi.toFixed(2)}% ={" "}
            <span className="text-positive">{calc.mentalAdjustedPct.toFixed(2)}%</span>
          </p>
          <p className="mt-0.5 text-2xs text-muted">
            仅靠整包速估：{anchorPct}% {signChar} {wholeBaozi}% ={" "}
            <span className="font-mono font-semibold num">{calc.userWholePct}%</span>
            ；微调小数位后直接贴死精确值！
          </p>
        </div>

        <div className="rounded-control border border-positive/40 bg-positive-soft/60 p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1">
            <span className="text-2xs font-medium text-positive">精确真值核验</span>
            <CheckCircle2 className="size-4 text-positive" aria-hidden="true" />
          </div>
          <p className="mt-1 font-mono text-lg font-bold num text-ink">
            {calc.exactPct.toFixed(2)}%
          </p>
          <button
            type="button"
            onClick={() => handleSelectPreset(presetIdx)}
            className="mt-1 inline-flex min-h-[44px] items-center justify-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-2xs text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            重置本题推荐切法
          </button>
        </div>
      </div>
    </section>
  );
}
