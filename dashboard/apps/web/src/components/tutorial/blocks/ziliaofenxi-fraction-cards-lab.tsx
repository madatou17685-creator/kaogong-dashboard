"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Sparkles, XCircle } from "lucide-react";
import { cn } from "@/lib/cn";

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

export function ZiliaofenxiFractionCardsLab() {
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
          <Sparkles className="size-4 shrink-0 text-mark" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 百化分 & 415 闪卡速记器
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="练习模式切换">
          <button
            type="button"
            aria-pressed={mode === "cards"}
            onClick={() => setMode("cards")}
            className={cn(
              "inline-flex min-h-[44px] items-center justify-center rounded-control border px-3 py-1.5 text-xs transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              mode === "cards"
                ? "border-accent bg-accent-soft font-semibold text-accent"
                : "border-line bg-surface-2 text-muted hover:text-ink",
            )}
          >
            翻卡记忆 (<span className="num">{visibleCards.length}</span>)
          </button>
          <button
            type="button"
            aria-pressed={mode === "quiz"}
            onClick={() => setMode("quiz")}
            className={cn(
              "inline-flex min-h-[44px] items-center justify-center rounded-control border px-3 py-1.5 text-xs transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              mode === "quiz"
                ? "border-accent bg-accent-soft font-semibold text-accent"
                : "border-line bg-surface-2 text-muted hover:text-ink",
            )}
          >
            极速抢答{" "}
            {total > 0 ? (
              <span className="ml-1 font-mono num">
                ({hits}/{total})
              </span>
            ) : null}
          </button>
        </div>
      </div>

      {mode === "cards" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 pr-2">
              <input
                type="checkbox"
                checked={onlyHard}
                onChange={(e) => setOnlyHard(e.target.checked)}
                className="tap-expand size-4 accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
              <span>
                只看高频易忘互补组（<span className="num">1/6</span> ~ <span className="num">1/19</span>）
              </span>
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const all: Record<number, boolean> = {};
                  for (const c of visibleCards) all[c.n] = true;
                  setFlipped(all);
                }}
                className="inline-flex min-h-[44px] items-center rounded-control border border-line bg-surface-2 px-3 text-xs font-medium text-accent transition-colors hover:border-accent/50 hover:bg-accent-soft/40 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                全部翻开
              </button>
              <button
                type="button"
                onClick={() => setFlipped({})}
                className="inline-flex min-h-[44px] items-center rounded-control border border-line bg-surface-2 px-3 text-xs text-subtle transition-colors hover:text-ink motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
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
                    "flex min-h-[84px] flex-col items-start justify-between rounded-control border p-2.5 text-left motion-safe:transition-[transform,border-color,background-color] motion-safe:active:scale-[0.99] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                    isOpen
                      ? "border-accent/50 bg-accent-soft/45"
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
                      <p className="font-mono font-semibold num text-accent">
                        = 1 / {card.n}
                      </p>
                      <p className="font-mono num text-muted">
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
                    "min-h-[44px] rounded-control border px-3 py-2.5 font-mono text-sm font-semibold num motion-safe:transition-[transform,border-color,background-color] motion-safe:active:scale-[0.98] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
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

          <div aria-live="polite">
            {picked !== null ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface px-3 py-2.5 text-xs">
                <div className="flex min-w-0 items-center gap-1.5">
                  {picked === quiz.target.n ? (
                    <CheckCircle2 className="size-4 shrink-0 text-positive" aria-hidden="true" />
                  ) : (
                    <XCircle className="size-4 shrink-0 text-negative" aria-hidden="true" />
                  )}
                  <span className="min-w-0 text-ink">
                    <span className="font-mono num">{quiz.target.pct}</span> ={" "}
                    <span className="font-mono num">1/{quiz.target.n}</span>
                    （正增长 <span className="font-mono num">÷{quiz.target.incDiv}</span>，负增长{" "}
                    <span className="font-mono num">÷{quiz.target.decDiv}</span>）
                    {quiz.target.pair ? ` · ${quiz.target.pair}` : ""}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={nextQuiz}
                  className="inline-flex min-h-[44px] items-center rounded-control bg-accent px-4 py-1.5 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-strong motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  下一题 →
                </button>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
