"use client";

import { useMemo, useState } from "react";
import {
  Calculator,
  CheckCircle2,
  FlaskConical,
  Gauge,
  RefreshCw,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { DivToMulSandbox } from "@/components/tutorial/blocks/ziliaofenxi-div-to-mul-lab";

export type ZlxVisualLabKind =
  | "zlx-fraction-cards"
  | "zlx-rounding-lab"
  | "zlx-div-to-mul"
  | "zlx-assume-assign"
  | "zlx-saltwater-lever";

// ============================================================================
// 1. 百化分 & 415 份数法闪卡速记器（2.2 小分互换 / 2.4 415）
// ============================================================================

interface FractionCard {
  n: number;
  pct: string;
  exact: number;
  pair?: string;
  incDiv: number;
  decDiv: number;
  hard?: boolean;
}

const FRACTION_CARDS: readonly FractionCard[] = [
  { n: 2, pct: "50%", exact: 50, incDiv: 3, decDiv: 1 },
  { n: 3, pct: "33.3%", exact: 33.33, incDiv: 4, decDiv: 2 },
  { n: 4, pct: "25%", exact: 25, incDiv: 5, decDiv: 3 },
  { n: 5, pct: "20%", exact: 20, incDiv: 6, decDiv: 4 },
  { n: 6, pct: "16.7%", exact: 16.67, pair: "6 × 16.7 ≈ 100（互补 1/16=6.25%）", incDiv: 7, decDiv: 5, hard: true },
  { n: 7, pct: "14.3%", exact: 14.29, pair: "7 × 14.3 ≈ 100（与 1/14=7.1% 互为对子）", incDiv: 8, decDiv: 6, hard: true },
  { n: 8, pct: "12.5%", exact: 12.5, pair: "8 × 12.5 = 100（1/8 与 12.5% 必背）", incDiv: 9, decDiv: 7 },
  { n: 9, pct: "11.1%", exact: 11.11, pair: "9 × 11.1 ≈ 100（与 1/11=9.1% 互为对子）", incDiv: 10, decDiv: 8, hard: true },
  { n: 10, pct: "10%", exact: 10, incDiv: 11, decDiv: 9 },
  { n: 11, pct: "9.1%", exact: 9.09, pair: "11 × 9.1 ≈ 100（与 1/9=11.1% 互为对子）", incDiv: 12, decDiv: 10, hard: true },
  { n: 12, pct: "8.3%", exact: 8.33, pair: "12 × 8.33 = 100（与 1/8=12.5% 近似对子）", incDiv: 13, decDiv: 11, hard: true },
  { n: 13, pct: "7.7%", exact: 7.69, pair: "13 × 7.7 ≈ 100（与 1/13 死记 7.7%）", incDiv: 14, decDiv: 12, hard: true },
  { n: 14, pct: "7.1%", exact: 7.14, pair: "14 × 7.14 = 100（与 1/7=14.3% 互为对子）", incDiv: 15, decDiv: 13, hard: true },
  { n: 15, pct: "6.7%", exact: 6.67, pair: "15 × 6.67 = 100（1/15 是 1/3 的五分之一）", incDiv: 16, decDiv: 14, hard: true },
  { n: 16, pct: "6.25%", exact: 6.25, pair: "16 × 6.25 = 100（1/8=12.5% 的一半）", incDiv: 17, decDiv: 15, hard: true },
  { n: 17, pct: "5.9%", exact: 5.88, pair: "17 × 5.9 ≈ 100（高频难题锚点）", incDiv: 18, decDiv: 16, hard: true },
  { n: 18, pct: "5.6%", exact: 5.56, pair: "18 × 5.56 = 100（1/9=11.1% 的一半）", incDiv: 19, decDiv: 17, hard: true },
  { n: 19, pct: "5.3%", exact: 5.26, pair: "19 × 5.26 = 100（介于 5.6% 与 5.0% 中间）", incDiv: 20, decDiv: 18, hard: true },
  { n: 20, pct: "5%", exact: 5, incDiv: 21, decDiv: 19 },
];

function buildQuizRound(index: number) {
  const pool = FRACTION_CARDS.filter((c) => c.n >= 3 && c.n <= 19);
  const target = pool[index % pool.length]!;
  const offsets = [-2, -1, 1, 2, 3, -3];
  const distractors: number[] = [];
  for (const off of offsets) {
    const cand = target.n + off;
    if (cand >= 2 && cand <= 20 && cand !== target.n && !distractors.includes(cand)) {
      distractors.push(cand);
    }
    if (distractors.length === 3) break;
  }
  const options = [target.n, ...distractors].sort((a, b) => a - b);
  return { target, options };
}

function FractionCardsLab() {
  const [mode, setMode] = useState<"cards" | "quiz">("cards");
  const [onlyHard, setOnlyHard] = useState(false);
  const [flipped, setFlipped] = useState<Record<number, boolean>>({});

  // Quiz state
  const [quizSeed, setQuizSeed] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const [total, setTotal] = useState(0);
  const [hits, setHits] = useState(0);

  const visibleCards = useMemo(
    () => (onlyHard ? FRACTION_CARDS.filter((c) => c.hard) : FRACTION_CARDS),
    [onlyHard],
  );

  const quiz = useMemo(() => buildQuizRound(quizSeed * 7 + 3), [quizSeed]);

  const toggleCard = (n: number) =>
    setFlipped((prev) => ({ ...prev, [n]: !prev[n] }));

  const handlePick = (n: number) => {
    if (picked !== null) return;
    setPicked(n);
    setTotal((t) => t + 1);
    if (n === quiz.target.n) {
      setHits((h) => h + 1);
      setStreak((s) => s + 1);
    } else {
      setStreak(0);
    }
  };

  const nextQuiz = () => {
    setPicked(null);
    setQuizSeed((s) => s + 1);
  };

  return (
    <section
      data-visual-lab="zlx-fraction-cards"
      className="riso-sheet space-y-3 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 百化分 & 415 闪卡速记器
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode("cards")}
            className={cn(
              "rounded-control border px-2.5 py-1 text-2xs transition-colors",
              mode === "cards"
                ? "border-accent bg-accent-soft font-medium text-accent"
                : "border-line bg-surface-2 text-muted hover:text-ink",
            )}
          >
            翻卡记忆 ({visibleCards.length})
          </button>
          <button
            type="button"
            onClick={() => setMode("quiz")}
            className={cn(
              "rounded-control border px-2.5 py-1 text-2xs transition-colors",
              mode === "quiz"
                ? "border-accent bg-accent-soft font-medium text-accent"
                : "border-line bg-surface-2 text-muted hover:text-ink",
            )}
          >
            极速抢答 {total > 0 ? `(${hits}/${total})` : ""}
          </button>
        </div>
      </div>

      {mode === "cards" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={onlyHard}
                onChange={(e) => setOnlyHard(e.target.checked)}
                className="accent-accent"
              />
              只看高频易忘互补组（1/6 ~ 1/19）
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const all: Record<number, boolean> = {};
                  for (const c of visibleCards) all[c.n] = true;
                  setFlipped(all);
                }}
                className="text-2xs text-accent hover:underline"
              >
                全部翻开
              </button>
              <button
                type="button"
                onClick={() => setFlipped({})}
                className="text-2xs text-subtle hover:text-ink"
              >
                全部盖上
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {visibleCards.map((card) => {
              const isOpen = Boolean(flipped[card.n]);
              return (
                <button
                  key={card.n}
                  type="button"
                  onClick={() => toggleCard(card.n)}
                  aria-pressed={isOpen}
                  className={cn(
                    "flex flex-col items-start justify-between rounded-control border p-2.5 text-left transition-colors",
                    isOpen
                      ? "border-accent/45 bg-accent-soft/45"
                      : "border-line bg-surface-2 hover:border-line-strong",
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="font-mono text-base font-bold num text-ink">
                      {card.pct}
                    </span>
                    <span className="text-2xs text-subtle">
                      {isOpen ? "已翻" : "点翻"}
                    </span>
                  </div>
                  {isOpen ? (
                    <div className="mt-1.5 w-full space-y-0.5 border-t border-line/70 pt-1.5 text-2xs">
                      <p className="font-mono font-semibold text-accent">
                        = 1 / {card.n}
                      </p>
                      <p className="font-mono text-muted">
                        增 ÷{card.incDiv} ｜ 减 ÷{card.decDiv}
                      </p>
                      {card.pair ? (
                        <p className="text-[11px] leading-4 text-subtle">
                          {card.pair}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="mt-1.5 text-[11px] text-subtle">
                      想一想 1/n 与 415 除数…
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-3 rounded-control border border-line bg-surface-2/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-muted">看到百分数，2 秒内选出对应分数 1/n：</span>
            <span className="font-mono text-xs num text-accent">
              连胜 {streak} ｜ 正确 {hits}/{total}
            </span>
          </div>

          <div className="py-2 text-center">
            <p className="font-mono text-3xl font-bold tracking-tight num text-ink">
              {quiz.target.pct}
            </p>
            <p className="mt-1 text-2xs text-subtle">
              （提示：想想哪个数与它相乘最接近 100）
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {quiz.options.map((n) => {
              const isSelected = picked === n;
              const isCorrect = n === quiz.target.n;
              return (
                <button
                  key={n}
                  type="button"
                  disabled={picked !== null}
                  onClick={() => handlePick(n)}
                  className={cn(
                    "rounded-control border px-3 py-2.5 font-mono text-sm font-semibold num transition-colors",
                    picked === null
                      ? "border-line bg-surface hover:border-accent hover:bg-accent-soft/40"
                      : isCorrect
                        ? "border-positive bg-positive-soft text-positive"
                        : isSelected
                          ? "border-negative bg-negative-soft text-negative"
                          : "border-line bg-surface/50 text-subtle",
                  )}
                >
                  1 / {n}
                </button>
              );
            })}
          </div>

          {picked !== null ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface px-3 py-2 text-xs">
              <div className="flex items-center gap-1.5">
                {picked === quiz.target.n ? (
                  <CheckCircle2 className="size-4 text-positive" aria-hidden />
                ) : (
                  <XCircle className="size-4 text-negative" aria-hidden />
                )}
                <span className="text-ink">
                  {quiz.target.pct} = 1/{quiz.target.n}（正增长 ÷{quiz.target.incDiv}，负增长 ÷
                  {quiz.target.decDiv}）
                  {quiz.target.pair ? ` · ${quiz.target.pair}` : ""}
                </span>
              </div>
              <button
                type="button"
                onClick={nextQuiz}
                className="rounded-control bg-accent px-3 py-1 text-xs font-medium text-accent-ink hover:bg-accent-strong"
              >
                下一题 →
              </button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

// ============================================================================
// 2. 截位放缩误差红绿灯演示器（2.3 除法与误差边界）
// ============================================================================

const ROUNDING_PRESETS = [
  { label: "467 ÷ 494（近 1 除法）", a: 467, b: 494 },
  { label: "157 ÷ 354（常规直除）", a: 157, b: 354 },
  { label: "117 ÷ 856（小商比值）", a: 117, b: 856 },
  { label: "680.7 ÷ 1.803（大增速基期）", a: 680.7, b: 1.803 },
  { label: "3151 ÷ 3359（大数比值）", a: 3151, b: 3359 },
] as const;

function roundSig(val: number, sig: 2 | 3, dir: "nearest" | "up" | "down"): number {
  if (val === 0) return 0;
  const mag = Math.floor(Math.log10(Math.abs(val)));
  const factor = 10 ** (sig - 1 - mag);
  const scaled = val * factor;
  const rounded =
    dir === "up"
      ? Math.ceil(scaled)
      : dir === "down"
        ? Math.floor(scaled)
        : Math.round(scaled);
  return rounded / factor;
}

function RoundingErrorLab() {
  const [presetIdx, setPresetIdx] = useState(0);
  const [sig, setSig] = useState<2 | 3>(2);
  const [mode, setMode] = useState<"nearest" | "same-up" | "opposite">("nearest");

  const preset = ROUNDING_PRESETS[presetIdx] ?? ROUNDING_PRESETS[0];
  const exact = preset.a / preset.b;
  const aDir = mode === "nearest" ? "nearest" : "up";
  const bDir = mode === "nearest" ? "nearest" : mode === "same-up" ? "up" : "down";
  const aR = roundSig(preset.a, sig, aDir);
  const bR = roundSig(preset.b, sig, bDir);
  const est = aR / bR;
  const relErrPct = Math.abs((est - exact) / exact) * 100;

  const badgeForGap = (gapPct: number) => {
    if (relErrPct <= gapPct * 0.45) {
      return { text: "绿灯安全", cls: "border-positive/40 bg-positive-soft text-positive" };
    }
    if (relErrPct <= gapPct * 0.85) {
      return { text: "黄灯临界", cls: "border-warning/40 bg-warning-soft text-warning" };
    }
    return { text: "红灯会错", cls: "border-negative/40 bg-negative-soft text-negative" };
  };

  return (
    <section
      data-visual-lab="zlx-rounding-lab"
      className="space-y-3 riso-sheet p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Gauge className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 截位与修约方向误差红绿灯
          </h3>
        </div>
        <span className="font-mono text-2xs text-subtle">
          直观验证「同增同减抵消，一增一减放大」
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {ROUNDING_PRESETS.map((p, idx) => (
          <button
            key={p.label}
            type="button"
            onClick={() => setPresetIdx(idx)}
            className={cn(
              "rounded-control border px-2.5 py-1 text-2xs transition-colors",
              presetIdx === idx
                ? "border-accent bg-accent-soft font-medium text-accent"
                : "border-line bg-surface-2 text-muted hover:text-ink",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <div className="rounded-control border border-line bg-surface-2/60 p-3 space-y-2">
          <p className="text-2xs font-medium text-subtle">① 截位有效数字</p>
          <div className="flex gap-2">
            {([2, 3] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setSig(n)}
                className={cn(
                  "flex-1 rounded-control border py-1.5 text-xs font-medium transition-colors",
                  sig === n
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                截 {n} 位有效数字
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-control border border-line bg-surface-2/60 p-3 space-y-2">
          <p className="text-2xs font-medium text-subtle">② 分子分母修约方向</p>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["nearest", "四舍五入"],
                ["same-up", "同向进位（抵消）"],
                ["opposite", "上进下舍（放大）"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={cn(
                  "rounded-control border px-2 py-1 text-2xs transition-colors",
                  mode === id
                    ? "border-accent bg-accent-soft font-medium text-accent"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-control border border-line bg-surface-2/40 p-3">
          <p className="text-2xs text-subtle">截位算式</p>
          <p className="mt-1 font-mono text-sm font-semibold num text-ink">
            {aR} ÷ {bR} = {est.toFixed(4)}
          </p>
          <p className="mt-0.5 font-mono text-2xs text-subtle">
            精确值 {exact.toFixed(4)}
          </p>
        </div>

        <div className="rounded-control border border-line bg-surface-2/40 p-3">
          <p className="text-2xs text-subtle">实际相对误差</p>
          <p
            className={cn(
              "mt-1 font-mono text-lg font-bold num",
              relErrPct <= 1 ? "text-positive" : relErrPct <= 3 ? "text-warning" : "text-negative",
            )}
          >
            {relErrPct.toFixed(2)}%
          </p>
          <p className="mt-0.5 text-2xs text-subtle">
            {est >= exact ? "估算偏大" : "估算偏小"}
          </p>
        </div>

        <div className="rounded-control border border-line bg-surface-2/40 p-3 space-y-1">
          <p className="text-2xs text-subtle">不同选项间距下安全性</p>
          {[1, 3, 5].map((gap) => {
            const b = badgeForGap(gap);
            return (
              <div key={gap} className="flex items-center justify-between text-2xs">
                <span className="text-muted">选项距 {gap}%</span>
                <span className={cn("rounded border px-1.5 py-0.5 font-medium", b.cls)}>
                  {b.text}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <p className="text-xs leading-5 text-muted">
        结论：除法算式中，分子与分母<strong>同方向放缩</strong>误差互相抵消；<strong>一增一减（上进下舍）</strong>误差直接叠加。选项间距 ≤ 2% 时请切「截 3 位」或直接用「等比放缩」。
      </p>
    </section>
  );
}

// ============================================================================
// 3. 假设分配交互沙盒（2.4 除法转换第一主武器）
// ============================================================================

interface AssumeCase {
  label: string;
  b: number;
  rPct: number;
  initialA1?: number;
}

const ASSUME_PRESETS: readonly AssumeCase[] = [
  { label: "B=588, R=12.8%（常规两层）", b: 588, rPct: 12.8 },
  { label: "B=1350, R=19%（笔记经典·三层）", b: 1350, rPct: 19, initialA1: 1000 },
  { label: "B=634, R=9.2%（就近负余数）", b: 634, rPct: 9.2 },
  { label: "B=958, R=25.4%（25% 档 4:1）", b: 958, rPct: 25.4 },
  { label: "B=740, R=33.5%（33% 档 3:1）", b: 740, rPct: 33.5 },
  { label: "B=820, R=51%（50% 档 2:1）", b: 820, rPct: 51 },
  { label: "B=4260, R=-18.5%（负增速对照）", b: 4260, rPct: -18.5 },
];

function round1(val: number): number {
  return Number(val.toFixed(1));
}

function defaultFirstA(b: number, rPct: number): number {
  const approxA = b / (1 + rPct / 100);
  const step = b >= 2000 ? 500 : b >= 1200 ? 100 : 100;
  return Math.max(step, Math.floor(approxA / step) * step);
}

interface LastStepRuleInfo {
  tag: string;
  formula: string;
  estHint: string;
}

function describeLastStepRule(rem: number, rPct: number): LastStepRuleInfo {
  if (rPct < 0) {
    return {
      tag: "负增速提醒",
      formula: "负增速拆余数易错符号（R ∈ [-10%, 0%] 优先切化除为乘）",
      estHint: `按符号核对：余数 ${rem}，X末 与 B' 反号，A末 = B' − X末`,
    };
  }
  if (rPct < 20) {
    const roughX = round1(rem * (rPct / 100));
    const near20 =
      rPct >= 17
        ? `；近 20% 也可按 5:1（${rem} ÷ 6 ≈ ${round1(rem / 6)}）`
        : "";
    return {
      tag: "R < 20% 速拆",
      formula: "X末 ≈ B' × R，再倒减 A末 = B' − X末",
      estHint: `口算 ${rem} × ${rPct}% ≈ ${roughX}${near20}`,
    };
  }
  if (rPct < 29) {
    return {
      tag: "R ≈ 25% 档（4 : 1）",
      formula: "X末 ≈ B' ÷ 5，再倒减 A末 = B' − X末",
      estHint: `口算 ${rem} ÷ 5 ≈ ${round1(rem / 5)}，余下归基期`,
    };
  }
  if (rPct < 42) {
    return {
      tag: "R ≈ 33% 档（3 : 1）",
      formula: "X末 ≈ B' ÷ 4，再倒减 A末 = B' − X末",
      estHint: `口算 ${rem} ÷ 4 ≈ ${round1(rem / 4)}，余下归基期`,
    };
  }
  if (rPct < 58) {
    return {
      tag: "R ≈ 50% 档（2 : 1）",
      formula: "X末 ≈ B' ÷ 3，再倒减 A末 = B' − X末",
      estHint: `口算 ${rem} ÷ 3 ≈ ${round1(rem / 3)}，余下归基期`,
    };
  }
  if (rPct < 78) {
    return {
      tag: "R ≈ 66% 档（3 : 2）",
      formula: "X末 ≈ B' × 2/5（先 ÷5 再 ×2），再倒减 A末 = B' − X末",
      estHint: `口算 ${rem} × 2/5 ≈ ${round1((rem * 2) / 5)}，余下归基期`,
    };
  }
  const half = round1(rem / 2);
  const bias =
    rPct < 100
      ? "R < 100%，平分后给 A 略多一点"
      : rPct > 100
        ? "R > 100%，平分后给 X 略多一点"
        : "R = 100%，恰好 1:1 平分";
  return {
    tag: "R ≥ 80% 档（平分微调）",
    formula: "先按 1 : 1 平分 B'，再据 R 与 100% 的大小微调",
    estHint: `先平分 ${half} | ${half}，${bias}`,
  };
}

function AssumeAssignSandbox() {
  const [cur, setCur] = useState<AssumeCase>(ASSUME_PRESETS[0]!);
  const [a1, setA1] = useState<number>(() => defaultFirstA(588, 12.8));

  const applyCase = (next: AssumeCase) => {
    setCur(next);
    setA1(next.initialA1 ?? defaultFirstA(next.b, next.rPct));
  };

  const randomCase = () => {
    const b = Math.floor(320 + Math.random() * 1150);
    const rPct = Number((4 + Math.random() * 48).toFixed(1));
    applyCase({ label: `随机 B=${b}, R=${rPct}%`, b, rPct });
  };

  const r = cur.rPct / 100;
  const exactA = cur.b / (1 + r);
  const exactX = cur.b - exactA;

  const x1 = round1(a1 * r);
  const rem1 = round1(cur.b - a1 - x1);

  const hasMidLayer = r > 0 && Math.abs(rem1 / (1 + r)) >= 100;
  const a2Mid = hasMidLayer
    ? Math.sign(rem1) * Math.floor(Math.abs(rem1 / (1 + r)) / 100) * 100
    : 0;
  const x2Mid = hasMidLayer ? round1(a2Mid * r) : 0;
  const remFinal = hasMidLayer ? round1(rem1 - a2Mid - x2Mid) : rem1;

  const aFinal = round1(remFinal / (1 + r));
  const xFinal = round1(remFinal - aFinal);

  const totalA = round1(a1 + a2Mid + aFinal);
  const totalX = round1(x1 + x2Mid + xFinal);

  const lastRule = describeLastStepRule(remFinal, cur.rPct);

  const step = cur.b >= 2000 ? 100 : 50;
  const baseMinA1 = Math.max(step, Math.floor((exactA * 0.5) / step) * step);
  const baseMaxA1 = Math.ceil((exactA * 1.35) / step) * step;
  const minA1 = cur.initialA1 !== undefined ? Math.min(baseMinA1, cur.initialA1) : baseMinA1;
  const maxA1 = cur.initialA1 !== undefined ? Math.max(baseMaxA1, cur.initialA1) : baseMaxA1;

  return (
    <section
      data-visual-lab="zlx-assume-assign"
      className="space-y-3 riso-sheet p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Calculator className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 假设分配分步拆解沙盒
          </h3>
        </div>
        <button
          type="button"
          onClick={randomCase}
          className="inline-flex items-center gap-1 rounded-control border border-accent/40 bg-accent-soft px-2.5 py-1 text-2xs font-medium text-accent hover:bg-accent/15"
        >
          <RefreshCw className="size-3" aria-hidden />
          随机生成 (B, R)
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {ASSUME_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => applyCase(p)}
            className={cn(
              "rounded-control border px-2.5 py-1 text-2xs transition-colors",
              cur.b === p.b && cur.rPct === p.rPct
                ? "border-accent bg-accent-soft font-medium text-accent"
                : "border-line bg-surface-2 text-muted hover:text-ink",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Step 1 滑杆抓整百 */}
      <div className="rounded-control border border-line bg-surface-2/60 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-ink">
            第一步：试抓好算的整千/整百基期 <span className="font-mono text-accent">A₁ = {a1}</span>
          </span>
          <button
            type="button"
            onClick={() => setA1(cur.initialA1 ?? defaultFirstA(cur.b, cur.rPct))}
            className="inline-flex items-center gap-1 text-2xs text-accent hover:underline"
          >
            <RotateCcw className="size-3" aria-hidden />
            一键抓最优整百
          </button>
        </div>
        <input
          type="range"
          min={minA1}
          max={maxA1}
          step={step}
          value={Math.min(maxA1, Math.max(minA1, a1))}
          onChange={(e) => setA1(Number(e.target.value))}
          aria-label="调整首轮假设基期 A1"
          className="w-full accent-accent"
        />
        <div className="flex justify-between font-mono text-2xs text-subtle">
          <span>{minA1}</span>
          <span>
            当前现期 B = {cur.b}，增长率 R = {cur.rPct > 0 ? `+${cur.rPct}%` : `${cur.rPct}%`}
          </span>
          <span>{maxA1}</span>
        </div>
      </div>

      {/* 多层拆解卡片 */}
      <div
        className={cn(
          "grid gap-2",
          hasMidLayer ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3",
        )}
      >
        <div className="rounded-control border border-accent/35 bg-accent-soft/35 p-3">
          <p className="text-2xs text-subtle">第 1 轮抓大数</p>
          <p className="mt-1 font-mono text-xs text-ink">
            A₁ = <strong>{a1}</strong>
          </p>
          <p className="font-mono text-xs text-ink">
            X₁ = {a1} × {cur.rPct}% = <strong>{x1}</strong>
          </p>
          <p className="mt-1 font-mono text-2xs text-muted">
            余数 B₁′ = {cur.b} − ({a1} + {x1}) = <strong>{rem1}</strong>
          </p>
        </div>

        {hasMidLayer ? (
          <div className="rounded-control border border-line bg-surface-2/60 p-3">
            <p className="text-2xs text-subtle">第 2 轮续抓整百（余数仍大）</p>
            <p className="mt-1 font-mono text-xs text-ink">
              A₂ = <strong>{a2Mid}</strong>
            </p>
            <p className="font-mono text-xs text-ink">
              X₂ = {a2Mid} × {cur.rPct}% = <strong>{x2Mid}</strong>
            </p>
            <p className="mt-1 font-mono text-2xs text-muted">
              余数 B₂′ = {rem1} − ({a2Mid} + {x2Mid}) = <strong>{remFinal}</strong>
            </p>
          </div>
        ) : null}

        <div className="rounded-control border border-line bg-surface-2/50 p-3 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <p className="text-2xs text-subtle">
              第 {hasMidLayer ? "3" : "2"} 轮 · 最后一步 B′ = {remFinal}
            </p>
            <span className="rounded border border-accent/35 bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
              {lastRule.tag}
            </span>
          </div>
          <p className="font-mono text-xs text-ink">
            A{hasMidLayer ? "₃" : "₂"} ≈ <strong>{aFinal}</strong>　｜　X{hasMidLayer ? "₃" : "₂"} ≈ <strong>{xFinal}</strong>
          </p>
          <p className="text-2xs leading-4 text-muted">{lastRule.formula}</p>
          <p className="font-mono text-2xs leading-4 text-subtle">{lastRule.estHint}</p>
        </div>

        <div className="rounded-control border border-positive/40 bg-positive-soft/45 p-3">
          <p className="text-2xs text-subtle">
            {hasMidLayer ? "三轮" : "两轮"}汇总（对照精确值）
          </p>
          <p className="mt-1 font-mono text-xs font-semibold text-ink">
            基期 A = {totalA}（精算 {exactA.toFixed(1)}）
          </p>
          <p className="font-mono text-xs font-semibold text-positive">
            增量 X = {totalX}（精算 {exactX.toFixed(1)}）
          </p>
          <p className="mt-1 text-2xs text-muted">
            恒满足 A + X = {round1(totalA + totalX).toFixed(1)} = B
          </p>
        </div>
      </div>
    </section>
  );
}

// ============================================================================
// 4. 盐水动态杠杆 & 现期代基期误差演示器（5.1 / 5.2 / 5.3）
// ============================================================================

function SaltwaterLeverLab() {
  const [r1, setR1] = useState(4);
  const [r2, setR2] = useState(24);
  const [ratioIdx, setRatioIdx] = useState(2); // 0..4 => 1:3, 1:2, 1:1, 2:1, 3:1
  const [showPresentTrap, setShowPresentTrap] = useState(true);

  const ratios = [
    { label: "1 ∶ 3（部分2大）", a1: 1, a2: 3 },
    { label: "1 ∶ 2", a1: 1, a2: 2 },
    { label: "1 ∶ 1（等量居中）", a1: 1, a2: 1 },
    { label: "2 ∶ 1", a1: 2, a2: 1 },
    { label: "3 ∶ 1（部分1大）", a1: 3, a2: 1 },
  ] as const;

  const chosen = ratios[ratioIdx] ?? ratios[2];
  const rTrue = (chosen.a1 * r1 + chosen.a2 * r2) / (chosen.a1 + chosen.a2);
  // 若误用现期量比 B1:B2 = A1(1+r1) : A2(1+r2) 去求混合 R
  const b1 = chosen.a1 * (1 + r1 / 100);
  const b2 = chosen.a2 * (1 + r2 / 100);
  const rTrap = (b1 * r1 + b2 * r2) / (b1 + b2);
  const drift = rTrap - rTrue;

  // Map [-20, 40] -> SVG x [60, 540]
  const toX = (val: number) => 60 + ((val - -20) / 60) * 480;
  const x1 = toX(r1);
  const x2 = toX(r2);
  const xTrue = toX(rTrue);
  const xTrap = toX(rTrap);

  return (
    <section
      data-visual-lab="zlx-saltwater-lever"
      className="space-y-3 riso-sheet p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <FlaskConical className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 盐水动态杠杆 &「现期代基期」误差演示
          </h3>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-2xs text-muted">
          <input
            type="checkbox"
            checked={showPresentTrap}
            onChange={(e) => setShowPresentTrap(e.target.checked)}
            className="accent-accent"
          />
          叠加误用「现期量比」偏移点
        </label>
      </div>

      {/* 交互滑杆 */}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs">
          <span className="flex justify-between text-muted">
            <span>部分 1 增速 R₁</span>
            <strong className="font-mono num text-ink">{r1}%</strong>
          </span>
          <input
            type="range"
            min={-20}
            max={40}
            step={1}
            value={r1}
            onChange={(e) => setR1(Number(e.target.value))}
            className="w-full accent-accent"
          />
        </label>

        <label className="space-y-1 text-xs">
          <span className="flex justify-between text-muted">
            <span>部分 2 增速 R₂</span>
            <strong className="font-mono num text-ink">{r2}%</strong>
          </span>
          <input
            type="range"
            min={-20}
            max={40}
            step={1}
            value={r2}
            onChange={(e) => setR2(Number(e.target.value))}
            className="w-full accent-accent"
          />
        </label>

        <div className="space-y-1 text-xs">
          <span className="block text-muted">基期量之比 A₁ ∶ A₂</span>
          <div className="flex flex-wrap gap-1">
            {ratios.map((rt, idx) => (
              <button
                key={rt.label}
                type="button"
                onClick={() => setRatioIdx(idx)}
                className={cn(
                  "rounded border px-1.5 py-0.5 font-mono text-2xs transition-colors",
                  ratioIdx === idx
                    ? "border-accent bg-accent-soft font-semibold text-accent"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {rt.a1}:{rt.a2}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 动态 SVG 线段杠杆 */}
      <div className="overflow-x-auto rounded-control border border-line bg-surface-2/40 p-2">
        <svg
          viewBox="0 0 600 132"
          className="mx-auto w-full max-w-[600px]"
          role="img"
          aria-label="盐水混合增长率动态线段杠杆"
        >
          {/* 刻度背景轴 -20%..40% */}
          <line x1="60" y1="68" x2="540" y2="68" stroke="var(--line-sheet)" strokeWidth="2" />
          {[-20, -10, 0, 10, 20, 30, 40].map((tick) => {
            const tx = toX(tick);
            return (
              <g key={tick}>
                <line x1={tx} y1="63" x2={tx} y2="73" stroke="var(--subtle)" strokeWidth="1.2" />
                <text x={tx} y="88" textAnchor="middle" fontSize="10" fill="var(--muted)">
                  {tick}%
                </text>
              </g>
            );
          })}

          {/* 活跃线段 R1 -> R2 */}
          <line x1={x1} y1="68" x2={x2} y2="68" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" />

          {/* R1 点 */}
          <circle cx={x1} cy="68" r="6" fill="var(--accent)" stroke="var(--surface)" strokeWidth="1.5" />
          <text x={x1} y="46" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--accent)">
            R₁={r1}% (A₁={chosen.a1})
          </text>

          {/* R2 点 */}
          <circle cx={x2} cy="68" r="6" fill="var(--positive)" stroke="var(--surface)" strokeWidth="1.5" />
          <text x={x2} y="30" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--positive)">
            R₂={r2}% (A₂={chosen.a2})
          </text>

          {/* 真实整体 R 支点 */}
          <polygon
            points={`${xTrue},74 ${xTrue - 7},87 ${xTrue + 7},87`}
            fill="var(--warning)"
          />
          <circle cx={xTrue} cy="68" r="6.5" fill="var(--warning)" stroke="var(--surface)" strokeWidth="1.5" />
          <text x={xTrue} y="108" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--warning)">
            真实 R = {rTrue.toFixed(1)}%
          </text>

          {/* 误用现期量比偏移点 */}
          {showPresentTrap && Math.abs(drift) >= 0.05 ? (
            <g>
              <line
                x1={xTrap}
                y1="52"
                x2={xTrap}
                y2="82"
                stroke="var(--negative)"
                strokeWidth="2"
                strokeDasharray="3 2"
              />
              <circle cx={xTrap} cy="68" r="4.5" fill="var(--negative)" />
              <text x={xTrap} y="124" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--negative)">
                现期代基期误算 {rTrap.toFixed(1)}%（偏 {drift > 0 ? `+${drift.toFixed(2)}` : drift.toFixed(2)}pp）
              </text>
            </g>
          ) : null}
        </svg>
      </div>

      <div className="grid gap-2 text-xs sm:grid-cols-2">
        <div className="rounded-control border border-line bg-surface-2/50 px-3 py-2">
          <span className="text-subtle">反比核验：</span>
          <span className="font-mono text-ink">
            d₁ = {Math.abs(rTrue - r1).toFixed(1)}% ｜ d₂ = {Math.abs(r2 - rTrue).toFixed(1)}% ⇒ d₂∶d₁ ={" "}
            {chosen.a1}∶{chosen.a2} = A₁∶A₂
          </span>
        </div>
        <div className="rounded-control border border-line bg-surface-2/50 px-3 py-2 text-muted">
          {Math.abs(drift) < 0.3
            ? "当前增速差较小，用现期量代基期量误差不到 0.3 个百分点（安全）。"
            : `增速差达 ${Math.abs(r2 - r1)}pp：现期代基期会向增速高的一侧漂移 ${Math.abs(drift).toFixed(2)}pp，近选项务必修正！`}
        </div>
      </div>
    </section>
  );
}

export function ZiliaofenxiVisualLab({ labKind }: { labKind: ZlxVisualLabKind }) {
  switch (labKind) {
    case "zlx-fraction-cards":
      return <FractionCardsLab />;
    case "zlx-rounding-lab":
      return <RoundingErrorLab />;
    case "zlx-div-to-mul":
      return <DivToMulSandbox />;
    case "zlx-assume-assign":
      return <AssumeAssignSandbox />;
    case "zlx-saltwater-lever":
      return <SaltwaterLeverLab />;
  }
}
