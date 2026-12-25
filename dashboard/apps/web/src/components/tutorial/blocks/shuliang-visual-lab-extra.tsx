"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import rough from "roughjs";
import {
  Calculator,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Dices,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { prefersReducedMotion } from "@/lib/motion";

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

function comb(n: number, m: number): number {
  if (m < 0 || m > n) return 0;
  const k = Math.min(m, n - m);
  let res = 1;
  for (let i = 1; i <= k; i += 1) {
    res = (res * (n - k + i)) / i;
  }
  return Math.round(res);
}

function fmtNum(val: number, digits = 2): string {
  const rounded = Number(val.toFixed(digits));
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(digits).replace(/\.?0+$/, "");
}

// ============================================================================
// 5. 不定方程与赋零法秒杀透视器（sl-indef-solver）
// ============================================================================

type IndefTab = "integer" | "zero";

interface IndefPreset {
  label: string;
  tag: string;
  a: number;
  b: number;
  c: number;
}

const INDEF_PRESETS: readonly IndefPreset[] = [
  { label: "3x + 4y = 25", tag: "奇偶秒杀", a: 3, b: 4, c: 25 },
  { label: "5x + 3y = 44", tag: "尾数 0/5", a: 5, b: 3, c: 44 },
  { label: "7x + 4y = 56", tag: "因子整除", a: 7, b: 4, c: 56 },
  { label: "7x + 4y = 53", tag: "综合实战", a: 7, b: 4, c: 53 },
];

type ZeroChoice = "y" | "x" | "z";

export function IndefSolverLab() {
  const [tab, setTab] = useState<IndefTab>("integer");
  const [a, setA] = useState(5);
  const [b, setB] = useState(3);
  const [c, setC] = useState(44);
  const [zeroVar, setZeroVar] = useState<ZeroChoice>("y");

  const analysis = useMemo(() => {
    const solutions: Array<{ x: number; y: number }> = [];
    const maxX = Math.floor((c - b) / a);
    for (let x = 1; x <= maxX; x += 1) {
      const rem = c - a * x;
      if (rem > 0 && rem % b === 0) {
        solutions.push({ x, y: rem / b });
      }
    }

    const aEven = a % 2 === 0;
    const bEven = b % 2 === 0;
    const cEven = c % 2 === 0;
    const gAC = gcd(a, c);
    const gBC = gcd(b, c);

    // 1. 奇偶判定
    let parityHint = "两系数同奇偶，优先转向尾数法或整除特性。";
    let parityHit = false;
    if (aEven !== bEven) {
      parityHit = true;
      const oddVar = aEven ? "y" : "x";
      const evenTerm = aEven ? `${a}x` : `${b}y`;
      parityHint = cEven
        ? `${evenTerm} 必为偶数、常数 ${c} 为偶数 ⇒ ${oddVar} 必为偶数（直接砍半枚举量）！`
        : `${evenTerm} 必为偶数、常数 ${c} 为奇数 ⇒ ${oddVar} 必为奇数（排除全部偶数选项）！`;
    } else if (aEven && bEven && !cEven) {
      parityHit = true;
      parityHint = "两系数均为偶数而常数为奇数 ⇒ 奇偶矛盾，无正整数解！";
    }

    // 2. 尾数判定
    let tailHint = "系数不含 5 或 10，尾数收敛不明显。";
    let tailHit = false;
    if (a % 5 === 0 || b % 5 === 0) {
      tailHit = true;
      const var5 = a % 5 === 0 ? `${a}x` : `${b}y`;
      const otherTerm = a % 5 === 0 ? `${b}y` : `${a}x`;
      const cTail = c % 10;
      const targets = [(cTail - 0 + 10) % 10, (cTail - 5 + 10) % 10];
      tailHint = `${var5} 尾数必为 0 或 5 ⇒ ${otherTerm} 尾数只能是 ${targets[0]} 或 ${targets[1]}，一眼锁定解！`;
    }

    // 3. 因子整除
    let divHint = "系数与常数互质（gcd = 1），直接枚举较大系数项。";
    let divHit = false;
    if (gAC > 1 && gAC % b !== 0) {
      divHit = true;
      divHint = `gcd(${a}, ${c}) = ${gAC} ⇒ ${a}x 与 ${c} 均被 ${gAC} 整除 ⇒ y 必为 ${gAC / gcd(gAC, b)} 的倍数！`;
    } else if (gBC > 1 && gBC % a !== 0) {
      divHit = true;
      divHint = `gcd(${b}, ${c}) = ${gBC} ⇒ ${b}y 与 ${c} 均被 ${gBC} 整除 ⇒ x 必为 ${gBC / gcd(gBC, a)} 的倍数！`;
    }

    const trials: Array<{ x: number; rem: number; valid: boolean; y: number }> = [];
    const cap = Math.min(maxX, 12);
    for (let x = 1; x <= cap; x += 1) {
      const rem = c - a * x;
      trials.push({ x, rem, valid: rem > 0 && rem % b === 0, y: rem / b });
    }

    return { solutions, parityHint, parityHit, tailHint, tailHit, divHint, divHit, trials };
  }, [a, b, c]);

  // 赋零法固定真题：3x + 7y + z = 32, 4x + 10y + z = 43, 求 x + y + z
  const zeroResult = useMemo(() => {
    if (zeroVar === "y") {
      return {
        setLabel: "令最大系数 y = 0（强烈推荐）",
        eq1: "3x + z = 32",
        eq2: "4x + z = 43",
        solText: "两式直接相减：x = 11 ⇒ z = 32 − 33 = −1",
        sumText: "x + y + z = 11 + 0 + (−1) = 10",
        effort: "口算 3 秒（无分数、一步相减出解）",
        recommended: true,
      };
    }
    if (zeroVar === "x") {
      return {
        setLabel: "令 x = 0（可解但出现分数）",
        eq1: "7y + z = 32",
        eq2: "10y + z = 43",
        solText: "两式相减：3y = 11 ⇒ y = 11/3，z = 32 − 77/3 = 19/3",
        sumText: "x + y + z = 0 + 11/3 + 19/3 = 30/3 = 10",
        effort: "约 15 秒（分数通分易算错）",
        recommended: false,
      };
    }
    return {
      setLabel: "令 z = 0（二元消元略繁琐）",
      eq1: "3x + 7y = 32",
      eq2: "4x + 10y = 43",
      solText: "联立解得 x = 19/2，y = 1/2",
      sumText: "x + y + z = 19/2 + 1/2 + 0 = 10",
      effort: "约 20 秒（需要交叉消元）",
      recommended: false,
    };
  }, [zeroVar]);

  return (
    <section
      data-visual-lab="sl-indef-solver"
      className="space-y-3 riso-sheet p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Calculator className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 不定方程与赋零法秒杀透视器
          </h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["integer", "① 正整数型（奇偶/尾数/整除）"],
              ["zero", "② 非整数型（赋零法验证）"],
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

      {tab === "integer" ? (
        <div className="space-y-3">
          {/* Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-2xs text-subtle">真题预设：</span>
            {INDEF_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setA(p.a);
                  setB(p.b);
                  setC(p.c);
                }}
                className={cn(
                  "min-h-[36px] rounded-control border px-2.5 py-1 font-mono text-2xs transition-colors",
                  a === p.a && b === p.b && c === p.c
                    ? "border-mark bg-mark-soft font-medium text-mark"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {p.label}（{p.tag}）
              </button>
            ))}
          </div>

          {/* Sliders */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>x 系数 a</span>
                <strong className="font-mono tabular-nums text-accent">{a}</strong>
              </span>
              <input
                type="range"
                min={2}
                max={12}
                step={1}
                value={a}
                onChange={(e) => setA(Number(e.target.value))}
                aria-label="调整系数 a"
                className="w-full accent-accent"
              />
            </label>
            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>y 系数 b</span>
                <strong className="font-mono tabular-nums text-mark">{b}</strong>
              </span>
              <input
                type="range"
                min={2}
                max={12}
                step={1}
                value={b}
                onChange={(e) => setB(Number(e.target.value))}
                aria-label="调整系数 b"
                className="w-full accent-accent"
              />
            </label>
            <label className="space-y-1 rounded-control border border-accent/40 bg-accent-soft/25 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>常数项 c</span>
                <strong className="font-mono tabular-nums text-ink">{c}</strong>
              </span>
              <input
                type="range"
                min={15}
                max={120}
                step={1}
                value={c}
                onChange={(e) => setC(Number(e.target.value))}
                aria-label="调整常数 c"
                className="w-full accent-accent"
              />
            </label>
          </div>

          {/* Live equation banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface-2/50 px-3.5 py-2.5">
            <span className="font-mono text-base font-bold tabular-nums text-ink">
              <span className="text-accent">{a}x</span> +{" "}
              <span className="text-mark">{b}y</span> = {c}
              <span className="ml-2 text-xs font-normal text-subtle">（x, y ∈ ℤ⁺）</span>
            </span>
            <span className="rounded-[4px] border border-positive/40 bg-positive-soft px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-positive">
              合法正整数解：{analysis.solutions.length} 组
              {analysis.solutions.length > 0
                ? ` · ${analysis.solutions.map((s) => `(${s.x}, ${s.y})`).join("、")}`
                : ""}
            </span>
          </div>

          {/* Three triage cards */}
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            <div
              className={cn(
                "rounded-control border p-2.5 text-xs leading-5",
                analysis.parityHit
                  ? "border-accent/45 bg-accent-soft/30"
                  : "border-line bg-surface-2/40",
              )}
            >
              <p className="font-semibold text-ink">
                ① 奇偶特性 {analysis.parityHit ? "✓ 命中" : "· 未触发"}
              </p>
              <p className="mt-1 text-muted">{analysis.parityHint}</p>
            </div>
            <div
              className={cn(
                "rounded-control border p-2.5 text-xs leading-5",
                analysis.tailHit
                  ? "border-mark/45 bg-mark-soft/35"
                  : "border-line bg-surface-2/40",
              )}
            >
              <p className="font-semibold text-ink">
                ② 尾数特性 {analysis.tailHit ? "✓ 命中" : "· 未触发"}
              </p>
              <p className="mt-1 text-muted">{analysis.tailHint}</p>
            </div>
            <div
              className={cn(
                "rounded-control border p-2.5 text-xs leading-5",
                analysis.divHit
                  ? "border-positive/45 bg-positive-soft/35"
                  : "border-line bg-surface-2/40",
              )}
            >
              <p className="font-semibold text-ink">
                ③ 因子整除 {analysis.divHit ? "✓ 命中" : "· 未触发"}
              </p>
              <p className="mt-1 text-muted">{analysis.divHint}</p>
            </div>
          </div>

          {/* Candidate strip */}
          {analysis.trials.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-2xs text-subtle">
                x 试值扫描条（高亮绿框为合法正整数解，其余被整除/奇偶秒筛）：
              </p>
              <div className="flex flex-wrap gap-1.5 font-mono text-2xs tabular-nums">
                {analysis.trials.map((t) => (
                  <div
                    key={t.x}
                    className={cn(
                      "rounded-control border px-2 py-1",
                      t.valid
                        ? "border-positive bg-positive-soft font-bold text-positive"
                        : "border-line bg-surface-2/40 text-subtle opacity-70",
                    )}
                  >
                    x={t.x} → 余 {t.rem}
                    {t.valid ? ` ⇒ y=${t.y} ✓` : ` (÷${b} 不整)`}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-control border border-line bg-surface-2/50 p-3 text-xs leading-6">
            <p className="font-semibold text-ink">
              经典真题：已知{" "}
              <span className="font-mono text-accent">3x + 7y + z = 32</span>，
              <span className="font-mono text-mark">4x + 10y + z = 43</span>，求{" "}
              <span className="font-mono font-bold text-ink">x + y + z</span>（x, y, z 为实数单价）
            </p>
            <p className="mt-1 text-muted">
              因为未知数可取任意实数（单价可为小数/负数特值），整体和 x+y+z 是唯一常数——任令一个未知数为 0 结果严格不变！
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                ["y", "令 y = 0（最大系数归零 · 推荐）"],
                ["x", "令 x = 0（观察分数对比）"],
                ["z", "令 z = 0（观察消元对比）"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setZeroVar(k)}
                className={cn(
                  "min-h-[36px] rounded-control border px-3 py-1.5 text-xs transition-colors",
                  zeroVar === k
                    ? "border-accent bg-accent-soft font-medium text-accent"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div
            className={cn(
              "space-y-1.5 rounded-control border p-3.5 text-xs leading-6",
              zeroResult.recommended
                ? "border-positive/45 bg-positive-soft/35"
                : "border-warning/40 bg-warning-soft/35",
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-ink">{zeroResult.setLabel}</strong>
              <span className="rounded-[4px] border border-line bg-surface px-2 py-0.5 font-mono text-2xs text-muted">
                {zeroResult.effort}
              </span>
            </div>
            <p className="font-mono text-ink">
              化简方程组：① {zeroResult.eq1} ｜ ② {zeroResult.eq2}
            </p>
            <p className="text-muted">{zeroResult.solText}</p>
            <p className="font-mono text-sm font-bold text-positive">{zeroResult.sumText} ✓</p>
          </div>
        </div>
      )}
    </section>
  );
}

// ============================================================================
// 6. 三集合容斥韦恩图动态填数器（sl-venn-builder）
// ============================================================================

type VennHighlight = "standard" | "nonstandard";

interface VennPreset {
  label: string;
  onlyA: number;
  onlyB: number;
  onlyC: number;
  onlyAB: number;
  onlyBC: number;
  onlyAC: number;
  abc: number;
  neither: number;
}

const VENN_PRESETS: readonly VennPreset[] = [
  {
    label: "经典标准型示例（I=100）",
    onlyA: 24,
    onlyB: 20,
    onlyC: 18,
    onlyAB: 8,
    onlyBC: 7,
    onlyAC: 6,
    abc: 5,
    neither: 12,
  },
  {
    label: "2025 非标准高频（仅两项=18）",
    onlyA: 30,
    onlyB: 22,
    onlyC: 16,
    onlyAB: 7,
    onlyBC: 6,
    onlyAC: 5,
    abc: 8,
    neither: 6,
  },
  {
    label: "无都不满覆盖（都不=0）",
    onlyA: 15,
    onlyB: 18,
    onlyC: 12,
    onlyAB: 10,
    onlyBC: 8,
    onlyAC: 7,
    abc: 10,
    neither: 0,
  },
];

type SetCount = "two" | "three";
type VennStep = 0 | 1 | 2 | 3;

const VENN_STD_STEPS: ReadonlyArray<{
  badge: string;
  caption: string;
}> = [
  {
    badge: "0 / 3 · 全览",
    caption: "全览各互斥小块与三交中心，点击「播放」或「下一步」逐层看懂为什么标准型要 +1×ABC。",
  },
  {
    badge: "1 / 3 · 加总",
    caption: "先算 A + B + C：只A/只B/只C 算了 1 次；两两交集（斜线黄）算了 2 次；中心 ABC（斜线红）被算了 3 次！",
  },
  {
    badge: "2 / 3 · 减两两",
    caption: "减去 (AB + BC + AC)：两两交集从 ×2 降为 ×1 ✓，但中心 ABC 同时属于 AB、BC、AC，被减掉 3 次变成 ×0（漏算！）。",
  },
  {
    badge: "3 / 3 · 补三交",
    caption: "最后补回 +1×ABC（再加都不）：中心从 ×0 补回 ×1 ✓，全图所有有效区域恰好各算 1 次！",
  },
];

const VENN_NONSTD_STEPS: ReadonlyArray<{
  badge: string;
  caption: string;
}> = [
  {
    badge: "0 / 3 · 全览",
    caption: "非标准型题目给的是「仅两项之和（不含三交中心）」，注意和标准型的差别！",
  },
  {
    badge: "1 / 3 · 加总",
    caption: "先算 A + B + C：仅两项区算了 2 次，中心 ABC 算了 3 次！",
  },
  {
    badge: "2 / 3 · 减仅两项",
    caption: "减去「仅两项」：仅两项区降为 ×1 ✓，但「仅两项」不包含中心 ABC，所以中心依然是 ×3（多算了 2 次！）。",
  },
  {
    badge: "3 / 3 · 减二倍三交",
    caption: "最后必须减去 2×ABC（再加都不）：中心从 ×3 降为 ×1 ✓，全图恰好各算 1 次！",
  },
];

const VENN_TWO_STEPS: ReadonlyArray<{
  badge: string;
  caption: string;
}> = [
  {
    badge: "0 / 2 · 全览",
    caption: "二集合容斥基础：全集 I = 只A + 只B + AB + 都不。",
  },
  {
    badge: "1 / 2 · 加总 A+B",
    caption: "先算 A + B：只A、只B 各算 1 次，中间斜线交集 A∩B 被重复算了 2 次！",
  },
  {
    badge: "2 / 2 · 减交集",
    caption: "减去 1 次 A∩B（再加都不）：交集从 ×2 降为 ×1 ✓，恰好不重不漏！",
  },
];

function badgeStyle(state: "normal" | "x2" | "x3" | "x0" | "ok"): {
  fill: string;
  text: string;
} {
  if (state === "x2") return { fill: "var(--riso-butter)", text: "var(--riso-ink)" };
  if (state === "x3") return { fill: "var(--riso-coral)", text: "var(--riso-ink)" };
  if (state === "x0") return { fill: "var(--negative)", text: "var(--accent-ink)" };
  if (state === "ok") return { fill: "var(--riso-mint)", text: "var(--riso-ink)" };
  return { fill: "var(--surface)", text: "var(--ink)" };
}

export function VennBuilderLab() {
  const [setCount, setSetCount] = useState<SetCount>("three");
  const [onlyA, setOnlyA] = useState(24);
  const [onlyB, setOnlyB] = useState(20);
  const [onlyC, setOnlyC] = useState(18);
  const [onlyAB, setOnlyAB] = useState(8);
  const [onlyBC, setOnlyBC] = useState(7);
  const [onlyAC, setOnlyAC] = useState(6);
  const [abc, setAbc] = useState(5);
  const [neither, setNeither] = useState(12);
  const [viewMode, setViewMode] = useState<VennHighlight>("standard");
  const [step, setStep] = useState<VennStep>(0);
  const [playing, setPlaying] = useState(false);

  const roughRef = useRef<SVGSVGElement | null>(null);
  const clipBase = useId();
  const clipTwoA = `${clipBase}-2a`;
  const clipTwoB = `${clipBase}-2b`;
  const clipA = `${clipBase}-a`;
  const clipB = `${clipBase}-b`;
  const clipC = `${clipBase}-c`;

  const maxStep = setCount === "two" ? 2 : 3;
  const safeStep = Math.min(step, maxStep) as VennStep;

  useEffect(() => {
    if (!playing || prefersReducedMotion()) return;
    const timer = window.setTimeout(() => {
      setStep((prev) => {
        if (prev >= maxStep) {
          setPlaying(false);
          return prev;
        }
        return (prev + 1) as VennStep;
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [playing, step, maxStep]);

  // Rough.js 纸墨手绘轮廓与交集 hachure 斜线填充
  useEffect(() => {
    const svg = roughRef.current;
    if (!svg) return;
    svg.replaceChildren();
    const rc = rough.svg(svg);

    svg.appendChild(
      rc.rectangle(10, 10, 360, 245, {
        seed: 500,
        roughness: 0.9,
        stroke: "var(--line-strong)",
        strokeWidth: 1.8,
        fill: "var(--surface)",
        fillStyle: "solid",
      }),
    );

    const makeHatch = (
      cx: number,
      cy: number,
      d: number,
      fill: string,
      clipIds: string[],
      seed: number,
      angle: number,
      gap = 6,
    ) => {
      const outer = document.createElementNS("http://www.w3.org/2000/svg", "g");
      let current = outer;
      clipIds.forEach((cid, idx) => {
        if (idx === 0) {
          outer.setAttribute("clip-path", `url(#${cid})`);
        } else {
          const inner = document.createElementNS("http://www.w3.org/2000/svg", "g");
          inner.setAttribute("clip-path", `url(#${cid})`);
          current.appendChild(inner);
          current = inner;
        }
      });
      current.appendChild(
        rc.circle(cx, cy, d, {
          seed,
          roughness: 0.9,
          stroke: "none",
          fill,
          fillStyle: "hachure",
          hachureAngle: angle,
          hachureGap: gap,
          fillWeight: 2,
        }),
      );
      return outer;
    };

    if (setCount === "two") {
      // 二集合手绘圈 + 交集斜线
      svg.appendChild(
        rc.circle(146, 134, 146, {
          seed: 511,
          roughness: 1.15,
          stroke: "var(--accent)",
          strokeWidth: 2.1,
          fill: safeStep >= 1 ? "var(--riso-mint)" : "var(--accent-soft)",
          fillStyle: safeStep === 2 ? "hachure" : "solid",
          hachureGap: 12,
          fillWeight: 0.9,
        }),
      );
      svg.appendChild(
        rc.circle(234, 134, 146, {
          seed: 512,
          roughness: 1.15,
          stroke: "var(--mark)",
          strokeWidth: 2.1,
          fill: safeStep >= 1 ? "var(--riso-mint)" : "var(--mark-soft)",
          fillStyle: safeStep === 2 ? "hachure" : "solid",
          hachureGap: 12,
          fillWeight: 0.9,
        }),
      );
      if (safeStep === 1) {
        svg.appendChild(makeHatch(190, 134, 140, "var(--riso-butter)", [clipTwoA, clipTwoB], 513, -45, 5));
      } else if (safeStep === 2) {
        svg.appendChild(makeHatch(190, 134, 140, "var(--riso-mint)", [clipTwoA, clipTwoB], 514, 45, 6));
      } else {
        svg.appendChild(makeHatch(190, 134, 140, "var(--riso-butter)", [clipTwoA, clipTwoB], 515, -45, 8));
      }
      return;
    }

    // 三集合轮廓（圆心 A(190,98), B(148,162), C(232,162)，直径 128）
    const d3 = 128;
    const baseFill =
      safeStep === 3 ? "var(--riso-mint)" : "var(--surface-2)";
    svg.appendChild(
      rc.circle(190, 98, d3, {
        seed: 601,
        roughness: 1.1,
        stroke: "var(--accent)",
        strokeWidth: 2.1,
        fill: safeStep === 1 ? "var(--accent-soft)" : baseFill,
        fillStyle: safeStep === 3 ? "hachure" : "solid",
        hachureAngle: -45,
        hachureGap: 11,
        fillWeight: 1,
      }),
    );
    svg.appendChild(
      rc.circle(148, 162, d3, {
        seed: 602,
        roughness: 1.1,
        stroke: "var(--mark)",
        strokeWidth: 2.1,
        fill: safeStep === 1 ? "var(--mark-soft)" : baseFill,
        fillStyle: safeStep === 3 ? "hachure" : "solid",
        hachureAngle: 45,
        hachureGap: 11,
        fillWeight: 1,
      }),
    );
    svg.appendChild(
      rc.circle(232, 162, d3, {
        seed: 603,
        roughness: 1.1,
        stroke: "var(--positive)",
        strokeWidth: 2.1,
        fill: safeStep === 1 ? "var(--positive-soft)" : baseFill,
        fillStyle: safeStep === 3 ? "hachure" : "solid",
        hachureAngle: 0,
        hachureGap: 12,
        fillWeight: 0.9,
      }),
    );

    // 两两交集精确嵌套裁剪斜线（hachure）
    const pairFill =
      safeStep === 1
        ? "var(--riso-butter)"
        : safeStep >= 2
          ? "var(--riso-mint)"
          : "var(--riso-butter)";
    const pairGap = safeStep === 1 ? 5 : 8;
    svg.appendChild(makeHatch(169, 130, 120, pairFill, [clipA, clipB], 611, -40, pairGap));
    svg.appendChild(makeHatch(211, 130, 120, pairFill, [clipA, clipC], 612, 40, pairGap));
    svg.appendChild(makeHatch(190, 162, 120, pairFill, [clipB, clipC], 613, 0, pairGap));

    // 三交中心精确三重交集裁剪斜线
    const centerFill =
      safeStep === 1
        ? "var(--riso-coral)"
        : safeStep === 2
          ? viewMode === "standard"
            ? "var(--negative)"
            : "var(--riso-coral)"
          : safeStep === 3
            ? "var(--riso-mint)"
            : "var(--riso-coral)";
    svg.appendChild(
      makeHatch(190, 140, 84, centerFill, [clipA, clipB, clipC], 621, 55, safeStep === 0 ? 7 : 4.5),
    );
  }, [setCount, safeStep, viewMode, clipTwoA, clipTwoB, clipA, clipB, clipC]);

  const applyPreset = (p: VennPreset) => {
    setOnlyA(p.onlyA);
    setOnlyB(p.onlyB);
    setOnlyC(p.onlyC);
    setOnlyAB(p.onlyAB);
    setOnlyBC(p.onlyBC);
    setOnlyAC(p.onlyAC);
    setAbc(p.abc);
    setNeither(p.neither);
  };

  const A = onlyA + onlyAB + onlyAC + abc;
  const B = onlyB + onlyAB + onlyBC + abc;
  const C = onlyC + onlyBC + onlyAC + abc;
  const AB = onlyAB + abc;
  const BC = onlyBC + abc;
  const AC = onlyAC + abc;
  const onlyTwo = onlyAB + onlyBC + onlyAC;
  const totalTrue = onlyA + onlyB + onlyC + onlyTwo + abc + neither;
  const totalStd = A + B + C - AB - BC - AC + abc + neither;
  const totalNonStd = A + B + C - onlyTwo - 2 * abc + neither;

  // 二集合映射（复用 onlyA, onlyB, onlyAB, neither）
  const twoA = onlyA + onlyAB;
  const twoB = onlyB + onlyAB;
  const twoTotal = onlyA + onlyB + onlyAB + neither;

  const stepList =
    setCount === "two"
      ? VENN_TWO_STEPS
      : viewMode === "standard"
        ? VENN_STD_STEPS
        : VENN_NONSTD_STEPS;
  const activeStepMeta = stepList[safeStep] ?? stepList[0]!;

  // 各区域当前步骤角标
  const singleLabel = safeStep === 1 ? "×1" : safeStep >= 2 ? "×1✓" : "";
  const singleTone = safeStep === 3 ? "ok" : "normal";
  const pairLabel = safeStep === 1 ? "×2" : safeStep >= 2 ? "×1✓" : "";
  const pairTone = safeStep === 1 ? "x2" : safeStep >= 2 ? "ok" : "normal";
  const centerLabel =
    safeStep === 1
      ? "×3!"
      : safeStep === 2
        ? viewMode === "standard"
          ? "×0 漏!"
          : "×3 多2!"
        : safeStep === 3
          ? "×1✓"
          : "";
  const centerTone =
    safeStep === 1
      ? "x3"
      : safeStep === 2
        ? viewMode === "standard"
          ? "x0"
          : "x3"
        : safeStep === 3
          ? "ok"
          : "normal";

  const handleTogglePlay = () => {
    if (prefersReducedMotion()) {
      setPlaying(false);
      setStep((prev) => ((prev >= maxStep ? 0 : prev + 1) as VennStep));
      return;
    }
    if (safeStep >= maxStep) {
      setStep(0);
      setPlaying(true);
    } else {
      setPlaying((v) => !v);
    }
  };

  return (
    <section
      data-visual-lab="sl-venn-builder"
      className="space-y-3 riso-sheet p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <CircleDot className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 容斥韦恩图（Rough.js 手绘 + 分步去重高亮）
          </h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSetCount("two");
              setStep(0);
              setPlaying(false);
            }}
            className={cn(
              "min-h-[44px] rounded-control border px-2.5 py-1 text-xs transition-colors motion-reduce:transition-none",
              setCount === "two"
                ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                : "border-line bg-surface-2 text-muted hover:text-ink",
            )}
          >
            二集合基础
          </button>
          {(
            [
              ["standard", "三集合标准型"],
              ["nonstandard", "三集合非标准型"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSetCount("three");
                setViewMode(id);
                setPlaying(false);
              }}
              className={cn(
                "min-h-[44px] rounded-control border px-2.5 py-1 text-xs transition-colors motion-reduce:transition-none",
                setCount === "three" && viewMode === id
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Presets */}
      {setCount === "three" ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-2xs text-subtle">场景预设：</span>
          {VENN_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => applyPreset(p)}
              className="min-h-[44px] rounded-control border border-line bg-surface-2 px-2.5 py-1 text-2xs text-muted hover:border-mark hover:text-ink"
            >
              {p.label}
            </button>
          ))}
        </div>
      ) : null}

      {/* 分步去重播控条 */}
      <div className="rounded-control border-[1.5px] border-line-strong bg-surface-2 p-3 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            className="riso-tool min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1 bg-riso-butter px-3 text-xs font-bold text-riso-ink"
          >
            {playing ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
            {playing ? "暂停" : "分步演示"}
          </button>
          <button
            type="button"
            aria-label="上一步"
            disabled={safeStep === 0}
            onClick={() => {
              setPlaying(false);
              setStep((prev) => Math.max(0, prev - 1) as VennStep);
            }}
            className="riso-tool min-h-[44px] min-w-[44px] inline-flex items-center justify-center disabled:opacity-40"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="下一步"
            disabled={safeStep >= maxStep}
            onClick={() => {
              setPlaying(false);
              setStep((prev) => Math.min(maxStep, prev + 1) as VennStep);
            }}
            className="riso-tool min-h-[44px] min-w-[44px] inline-flex items-center justify-center disabled:opacity-40"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="重置分步"
            onClick={() => {
              setPlaying(false);
              setStep(0);
            }}
            className="riso-tool min-h-[44px] min-w-[44px] inline-flex items-center justify-center"
          >
            <RotateCcw className="size-3.5" aria-hidden />
          </button>

          <div className="ml-auto flex flex-wrap items-center gap-1">
            {stepList.map((s, i) => (
              <button
                key={s.badge}
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setStep(i as VennStep);
                }}
                className={cn(
                  "min-h-[44px] min-w-[44px] rounded-control border px-2 font-mono text-2xs font-bold num transition-colors motion-reduce:transition-none",
                  safeStep === i
                    ? "border-line-strong bg-riso-mint text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                {i}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs leading-5 text-ink">
          <span className="mr-1.5 rounded bg-riso-butter px-1.5 py-0.5 font-mono text-2xs font-bold num text-riso-ink">
            {activeStepMeta.badge}
          </span>
          {activeStepMeta.caption}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* Rough.js SVG Venn Diagram */}
        <div className="rounded-control border border-line bg-surface-2/40 p-2.5">
          <div className="relative mx-auto aspect-[380/265] w-full max-w-[380px] touch-pan-y">
            {/* 共享 defs：确保 roughSvg 也能引用精确嵌套 clipPath */}
            <svg width="0" height="0" className="absolute" aria-hidden="true">
              <defs>
                <clipPath id={clipTwoA}>
                  <circle cx="146" cy="134" r="73" />
                </clipPath>
                <clipPath id={clipTwoB}>
                  <circle cx="234" cy="134" r="73" />
                </clipPath>
                <clipPath id={clipA}>
                  <circle cx="190" cy="98" r="64" />
                </clipPath>
                <clipPath id={clipB}>
                  <circle cx="148" cy="162" r="64" />
                </clipPath>
                <clipPath id={clipC}>
                  <circle cx="232" cy="162" r="64" />
                </clipPath>
              </defs>
            </svg>
            <svg
              ref={roughRef}
              viewBox="0 0 380 265"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
            />
            <svg
              viewBox="0 0 380 265"
              role="img"
              aria-label={setCount === "two" ? "二集合容斥手绘韦恩图" : "三集合容斥手绘韦恩图"}
              className="relative h-full w-full"
            >

              {/* 外框标签 */}
              <text x="24" y="30" fontSize="11.5" fontWeight="700" fill="var(--ink)">
                全集 I = {setCount === "two" ? twoTotal : totalTrue}
              </text>
              <text x="356" y="242" textAnchor="end" fontSize="11" fontWeight="600" fill="var(--subtle)">
                都不 = {neither}
              </text>

              {setCount === "two" ? (
                <g>
                  <text x="112" y="54" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--accent)">
                    A = {twoA}
                  </text>
                  <text x="268" y="54" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--mark)">
                    B = {twoB}
                  </text>
                  {/* 只A */}
                  <rect x="92" y="116" width="44" height="32" rx="6" fill={badgeStyle(singleTone).fill} stroke="var(--line-strong)" strokeWidth="1.2" />
                  <text x="114" y="131" textAnchor="middle" fontSize="13" fontWeight="700" fill={badgeStyle(singleTone).text}>{onlyA}</text>
                  <text x="114" y="143" textAnchor="middle" fontSize="9.5" fill={badgeStyle(singleTone).text}>{singleLabel || "只A"}</text>
                  {/* 只B */}
                  <rect x="244" y="116" width="44" height="32" rx="6" fill={badgeStyle(singleTone).fill} stroke="var(--line-strong)" strokeWidth="1.2" />
                  <text x="266" y="131" textAnchor="middle" fontSize="13" fontWeight="700" fill={badgeStyle(singleTone).text}>{onlyB}</text>
                  <text x="266" y="143" textAnchor="middle" fontSize="9.5" fill={badgeStyle(singleTone).text}>{singleLabel || "只B"}</text>
                  {/* 交集 AB */}
                  <rect x="164" y="114" width="52" height="38" rx="8" fill={badgeStyle(pairTone).fill} stroke="var(--line-strong)" strokeWidth="1.6" />
                  <text x="190" y="131" textAnchor="middle" fontSize="14" fontWeight="700" fill={badgeStyle(pairTone).text}>{onlyAB}</text>
                  <text x="190" y="145" textAnchor="middle" fontSize="10" fontWeight="700" fill={badgeStyle(pairTone).text}>{pairLabel || "A∩B"}</text>
                </g>
              ) : (
                <g>
                  {/* Set headers */}
                  <text x="190" y="28" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--accent)">
                    A = {A}
                  </text>
                  <text x="58" y="218" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--mark)">
                    B = {B}
                  </text>
                  <text x="322" y="218" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="var(--positive)">
                    C = {C}
                  </text>

                  {/* 只A / 只B / 只C 衬底药丸 */}
                  <rect x="169" y="54" width="42" height="30" rx="6" fill={badgeStyle(singleTone).fill} stroke="var(--line-strong)" strokeWidth="1.1" />
                  <text x="190" y="68" textAnchor="middle" fontSize="12" fontWeight="700" fill={badgeStyle(singleTone).text}>{onlyA}</text>
                  <text x="190" y="80" textAnchor="middle" fontSize="9.5" fill={badgeStyle(singleTone).text}>{singleLabel || "只A"}</text>

                  <rect x="102" y="156" width="42" height="30" rx="6" fill={badgeStyle(singleTone).fill} stroke="var(--line-strong)" strokeWidth="1.1" />
                  <text x="123" y="170" textAnchor="middle" fontSize="12" fontWeight="700" fill={badgeStyle(singleTone).text}>{onlyB}</text>
                  <text x="123" y="182" textAnchor="middle" fontSize="9.5" fill={badgeStyle(singleTone).text}>{singleLabel || "只B"}</text>

                  <rect x="236" y="156" width="42" height="30" rx="6" fill={badgeStyle(singleTone).fill} stroke="var(--line-strong)" strokeWidth="1.1" />
                  <text x="257" y="170" textAnchor="middle" fontSize="12" fontWeight="700" fill={badgeStyle(singleTone).text}>{onlyC}</text>
                  <text x="257" y="182" textAnchor="middle" fontSize="9.5" fill={badgeStyle(singleTone).text}>{singleLabel || "只C"}</text>

                  {/* 两两交集 */}
                  <rect x="131" y="109" width="40" height="27" rx="6" fill={badgeStyle(pairTone).fill} stroke="var(--line-strong)" strokeWidth="1.2" />
                  <text x="151" y="122" textAnchor="middle" fontSize="11.5" fontWeight="700" fill={badgeStyle(pairTone).text}>{onlyAB}</text>
                  <text x="151" y="132" textAnchor="middle" fontSize="9" fontWeight="700" fill={badgeStyle(pairTone).text}>{pairLabel || "仅AB"}</text>

                  <rect x="209" y="109" width="40" height="27" rx="6" fill={badgeStyle(pairTone).fill} stroke="var(--line-strong)" strokeWidth="1.2" />
                  <text x="229" y="122" textAnchor="middle" fontSize="11.5" fontWeight="700" fill={badgeStyle(pairTone).text}>{onlyAC}</text>
                  <text x="229" y="132" textAnchor="middle" fontSize="9" fontWeight="700" fill={badgeStyle(pairTone).text}>{pairLabel || "仅AC"}</text>

                  <rect x="170" y="172" width="40" height="27" rx="6" fill={badgeStyle(pairTone).fill} stroke="var(--line-strong)" strokeWidth="1.2" />
                  <text x="190" y="185" textAnchor="middle" fontSize="11.5" fontWeight="700" fill={badgeStyle(pairTone).text}>{onlyBC}</text>
                  <text x="190" y="195" textAnchor="middle" fontSize="9" fontWeight="700" fill={badgeStyle(pairTone).text}>{pairLabel || "仅BC"}</text>

                  {/* 三交中心 */}
                  <circle
                    cx="190"
                    cy="141"
                    r="22"
                    fill={badgeStyle(centerTone).fill}
                    stroke="var(--line-strong)"
                    strokeWidth="2"
                  />
                  <text x="190" y="140" textAnchor="middle" fontSize="12.5" fontWeight="700" fill={badgeStyle(centerTone).text}>
                    {abc}
                  </text>
                  <text x="190" y="153" textAnchor="middle" fontSize="8.8" fontWeight="700" fill={badgeStyle(centerTone).text}>
                    {centerLabel || "ABC"}
                  </text>
                </g>
              )}
            </svg>
          </div>
        </div>

        {/* Sliders for key regions */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          {(setCount === "two"
            ? ([
                ["只 A", onlyA, setOnlyA, 50],
                ["只 B", onlyB, setOnlyB, 50],
                ["交集 A∩B", onlyAB, setOnlyAB, 25],
                ["都不满足", neither, setNeither, 30],
              ] as const)
            : ([
                ["只 A", onlyA, setOnlyA, 50],
                ["只 B", onlyB, setOnlyB, 50],
                ["只 C", onlyC, setOnlyC, 50],
                ["仅 AB", onlyAB, setOnlyAB, 25],
                ["仅 BC", onlyBC, setOnlyBC, 25],
                ["仅 AC", onlyAC, setOnlyAC, 25],
                ["三项 ABC（核心）", abc, setAbc, 25],
                ["都不满足", neither, setNeither, 30],
              ] as const)
          ).map(([label, val, setter, maxVal]) => (
            <label
              key={label}
              className={cn(
                "space-y-1 rounded-control border p-2",
                label.includes("ABC") || label.includes("交集")
                  ? "border-warning/50 bg-warning-soft/30"
                  : "border-line bg-surface-2/60",
              )}
            >
              <span className="flex justify-between text-muted">
                <span>{label}</span>
                <strong className="font-mono num text-ink">{val}</strong>
              </span>
              <input
                type="range"
                min={0}
                max={maxVal}
                step={1}
                value={val}
                onChange={(e) => setter(Number(e.target.value))}
                aria-label={`调整 ${label}`}
                className="w-full accent-accent"
              />
            </label>
          ))}
        </div>
      </div>

      {/* Live formula comparison */}
      {setCount === "two" ? (
        <div className="rounded-control border border-line-strong bg-surface-2 p-3 text-xs leading-5">
          <p className="font-semibold text-accent">二集合容斥公式</p>
          <p className="mt-1 font-mono num text-ink">
            I = A + B − A∩B + 都不 = ({twoA} + {twoB}) − {onlyAB} + {neither} ={" "}
            <strong>{twoTotal}</strong>
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 text-xs leading-5">
          <div
            className={cn(
              "rounded-control border p-3",
              viewMode === "standard"
                ? "border-accent bg-accent-soft/25"
                : "border-line bg-surface-2/40",
            )}
          >
            <p className="font-semibold text-accent">
              标准型（给两两交 AB={AB}、BC={BC}、AC={AC}）
            </p>
            <p className="mt-1 font-mono num text-ink">
              I = ({A}+{B}+{C}) − ({AB}+{BC}+{AC}) + {abc} + {neither} ={" "}
              <strong>{totalStd}</strong>
            </p>
            <p className="mt-1 text-2xs text-muted">
              中心三项被加 3 次、在两两交里减 3 次 ⇒ 最后必须 <strong>+1×ABC</strong> 补回！
            </p>
          </div>

          <div
            className={cn(
              "rounded-control border p-3",
              viewMode === "nonstandard"
                ? "border-warning bg-warning-soft/35"
                : "border-line bg-surface-2/40",
            )}
          >
            <p className="font-semibold text-warning">
              非标准型（给「仅两项」={onlyTwo}，不含三项！）
            </p>
            <p className="mt-1 font-mono num text-ink">
              I = ({A}+{B}+{C}) − {onlyTwo} − 2×{abc} + {neither} ={" "}
              <strong>{totalNonStd}</strong>
            </p>
            <p className="mt-1 text-2xs text-muted">
              高频死坑：「仅两项」没减过三项，中心三项在 A+B+C 里算了 3 次 ⇒ 必须{" "}
              <strong>−2×ABC</strong>！
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

// ============================================================================
// 7. 概率定位法与伯努利重复试验沙盒（sl-prob-simulator）
// ============================================================================

type ProbTab = "locate" | "bernoulli";
type LocateMode = "circle" | "row" | "group";
type MatchMode = "exact" | "bo3" | "bo5";

export function ProbSimulatorLab() {
  const [tab, setTab] = useState<ProbTab>("locate");
  const [locateMode, setLocateMode] = useState<LocateMode>("circle");
  const [circleN, setCircleN] = useState(8);
  const [rows, setRows] = useState(4);
  const [perRow, setPerRow] = useState(5);
  const [groups, setGroups] = useState(3);
  const [perGroup, setPerGroup] = useState(4);

  const [matchMode, setMatchMode] = useState<MatchMode>("bo3");
  const [pWin, setPWin] = useState(0.6);
  const [nTrials, setNTrials] = useState(5);
  const [kHits, setKHits] = useState(3);

  const safeK = Math.min(kHits, nTrials);

  // Locate calculation
  const locateCalc = useMemo(() => {
    if (locateMode === "circle") {
      const denom = circleN - 1;
      const numer = 2;
      const g = gcd(numer, denom);
      return {
        total: circleN,
        numer,
        denom,
        frac: `${numer / g}/${denom / g}`,
        pct: (numer / denom) * 100,
        explain: `先固定甲坐 1 号位，圆桌余 ${denom} 个空位中只有甲左右紧邻的 2 个位置合法 ⇒ 2/${denom} = ${numer / g}/${denom / g}`,
      };
    }
    if (locateMode === "row") {
      const total = rows * perRow;
      const denom = total - 1;
      const numer = perRow - 1;
      const g = gcd(numer, denom);
      return {
        total,
        numer,
        denom,
        frac: `${numer / g}/${denom / g}`,
        pct: (numer / denom) * 100,
        explain: `先固定甲在第 1 排，全厅余 ${denom} 座中同排仅剩 ${numer} 个空位 ⇒ ${numer}/${denom} = ${numer / g}/${denom / g}`,
      };
    }
    const total = groups * perGroup;
    const denom = total - 1;
    const numer = perGroup - 1;
    const g = gcd(numer, denom);
    return {
      total,
      numer,
      denom,
      frac: `${numer / g}/${denom / g}`,
      pct: (numer / denom) * 100,
      explain: `先固定甲在第 1 组，其余 ${denom} 个名额中同组剩 ${numer} 个空位 ⇒ ${numer}/${denom} = ${numer / g}/${denom / g}`,
    };
  }, [locateMode, circleN, rows, perRow, groups, perGroup]);

  // Bernoulli / series calculation
  const bernCalc = useMemo(() => {
    const q = 1 - pWin;
    if (matchMode === "exact") {
      const dist = Array.from({ length: nTrials + 1 }, (_, k) => ({
        k,
        prob: comb(nTrials, k) * Math.pow(pWin, k) * Math.pow(q, nTrials - k),
      }));
      const selected = dist[safeK]?.prob ?? 0;
      return {
        dist,
        headline: `P(X = ${safeK}) = C(${nTrials},${safeK}) × ${fmtNum(pWin, 2)}^${safeK} × ${fmtNum(q, 2)}^${nTrials - safeK} = ${(selected * 100).toFixed(2)}%`,
        breakdown: [
          `组合系数 C(${nTrials}, ${safeK}) = ${comb(nTrials, safeK)} 种位置排布`,
          `单条路径概率 = ${fmtNum(pWin, 2)}^${safeK} × ${fmtNum(q, 2)}^${nTrials - safeK}`,
        ],
        trap: "常规 n 次独立重复试验可直接乘 C(n, k)；但一旦遇到「打满/提前结束比赛」，必须拆出最后一局必胜！",
      };
    }
    if (matchMode === "bo3") {
      const p20 = pWin * pWin;
      const p21 = comb(2, 1) * pWin * q * pWin;
      const pWrong = comb(3, 2) * pWin * pWin * q;
      return {
        dist: [
          { k: 0, label: "2:0 完胜", prob: p20 },
          { k: 1, label: "2:1 险胜", prob: p21 },
          { k: 2, label: "总胜率", prob: p20 + p21 },
        ],
        headline: `三局两胜总胜率 = ${((p20 + p21) * 100).toFixed(2)}%（2:0 占 ${(p20 * 100).toFixed(1)}% + 2:1 占 ${(p21 * 100).toFixed(1)}%）`,
        breakdown: [
          `① 2:0 结束：p² = ${(p20 * 100).toFixed(2)}%`,
          `② 2:1 结束：前 2 局 1 胜 1 负 × 第 3 局必胜 = C(2,1)·p(1−p)·p = ${(p21 * 100).toFixed(2)}%`,
        ],
        trap: `避坑红线：若错用 C(3,2)p²(1−p) = ${(pWrong * 100).toFixed(1)}%，会把「前两局已 2:0 结束还要再打第 3 局输」算进去！`,
      };
    }
    const p30 = Math.pow(pWin, 3);
    const p31 = comb(3, 2) * Math.pow(pWin, 2) * q * pWin;
    const p32 = comb(4, 2) * Math.pow(pWin, 2) * Math.pow(q, 2) * pWin;
    const total = p30 + p31 + p32;
    return {
      dist: [
        { k: 0, label: "3:0", prob: p30 },
        { k: 1, label: "3:1", prob: p31 },
        { k: 2, label: "3:2", prob: p32 },
        { k: 3, label: "总胜率", prob: total },
      ],
      headline: `五局三胜总胜率 = ${(total * 100).toFixed(2)}%（3:0 + 3:1 + 3:2）`,
      breakdown: [
        `① 3:0 = p³ = ${(p30 * 100).toFixed(2)}%`,
        `② 3:1 = C(3,2)p²q · p = ${(p31 * 100).toFixed(2)}%`,
        `③ 3:2 = C(4,2)p²q² · p = ${(p32 * 100).toFixed(2)}%`,
      ],
      trap: "五局三胜（k 胜制）铁律：最后 1 局必为胜方拿下，只在前面 (m−1) 局里用组合数挑胜局位置！",
    };
  }, [matchMode, pWin, nTrials, safeK]);

  return (
    <section
      data-visual-lab="sl-prob-simulator"
      className="space-y-3 riso-sheet p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Dices className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 概率定位法与伯努利赛制沙盒
          </h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["locate", "① 定位法秒杀（圆桌/同排/同组）"],
              ["bernoulli", "② 伯努利 & 多局胜负树"],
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

      {tab === "locate" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["circle", "圆桌相邻（2/(n−1)）"],
                ["row", "多排同排（(k−1)/(Rk−1)）"],
                ["group", "均匀分组同组（(m−1)/(Gm−1)）"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setLocateMode(id)}
                className={cn(
                  "min-h-[36px] rounded-control border px-2.5 py-1 text-2xs transition-colors",
                  locateMode === id
                    ? "border-mark bg-mark-soft font-medium text-mark"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Controls */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {locateMode === "circle" ? (
              <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs md:col-span-2">
                <span className="flex justify-between text-muted">
                  <span>圆桌总人数 n</span>
                  <strong className="font-mono tabular-nums text-ink">{circleN} 人</strong>
                </span>
                <input
                  type="range"
                  min={4}
                  max={16}
                  step={1}
                  value={circleN}
                  onChange={(e) => setCircleN(Number(e.target.value))}
                  aria-label="调整圆桌人数"
                  className="w-full accent-accent"
                />
              </label>
            ) : locateMode === "row" ? (
              <>
                <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                  <span className="flex justify-between text-muted">
                    <span>排数 R</span>
                    <strong className="font-mono tabular-nums text-ink">{rows} 排</strong>
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={6}
                    step={1}
                    value={rows}
                    onChange={(e) => setRows(Number(e.target.value))}
                    aria-label="调整排数"
                    className="w-full accent-accent"
                  />
                </label>
                <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                  <span className="flex justify-between text-muted">
                    <span>每排座位数 k</span>
                    <strong className="font-mono tabular-nums text-ink">{perRow} 座</strong>
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={8}
                    step={1}
                    value={perRow}
                    onChange={(e) => setPerRow(Number(e.target.value))}
                    aria-label="调整每排座位数"
                    className="w-full accent-accent"
                  />
                </label>
              </>
            ) : (
              <>
                <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                  <span className="flex justify-between text-muted">
                    <span>小组数 G</span>
                    <strong className="font-mono tabular-nums text-ink">{groups} 组</strong>
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={5}
                    step={1}
                    value={groups}
                    onChange={(e) => setGroups(Number(e.target.value))}
                    aria-label="调整小组数"
                    className="w-full accent-accent"
                  />
                </label>
                <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                  <span className="flex justify-between text-muted">
                    <span>每组人数 m</span>
                    <strong className="font-mono tabular-nums text-ink">{perGroup} 人</strong>
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={6}
                    step={1}
                    value={perGroup}
                    onChange={(e) => setPerGroup(Number(e.target.value))}
                    aria-label="调整每组人数"
                    className="w-full accent-accent"
                  />
                </label>
              </>
            )}
          </div>

          {/* Seat visualization */}
          <div className="rounded-control border border-line bg-surface-2/40 p-3">
            {locateMode === "circle" ? (
              <svg
                viewBox="0 0 360 185"
                className="mx-auto w-full max-w-[360px]"
                role="img"
                aria-label="圆桌定位法座位示意图"
              >
                <circle
                  cx="180"
                  cy="92"
                  r="48"
                  fill="var(--surface)"
                  stroke="var(--line-strong)"
                  strokeWidth="2"
                />
                <text x="180" y="96" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--muted)">
                  {circleN} 人圆桌
                </text>
                {Array.from({ length: circleN }, (_, idx) => {
                  const angle = (idx / circleN) * 2 * Math.PI - Math.PI / 2;
                  const sx = 180 + 68 * Math.cos(angle);
                  const sy = 92 + 68 * Math.sin(angle);
                  const isAnchor = idx === 0;
                  const isValid = idx === 1 || idx === circleN - 1;
                  return (
                    <g key={idx}>
                      <circle
                        cx={sx}
                        cy={sy}
                        r={isAnchor ? 12 : 10}
                        fill={
                          isAnchor
                            ? "var(--accent)"
                            : isValid
                              ? "var(--positive)"
                              : "var(--surface)"
                        }
                        stroke={
                          isAnchor
                            ? "var(--accent)"
                            : isValid
                              ? "var(--positive)"
                              : "var(--line-strong)"
                        }
                        strokeWidth="1.8"
                      />
                      <text
                        x={sx}
                        y={sy + 3.5}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight="700"
                        fill={isAnchor || isValid ? "var(--accent-ink)" : "var(--subtle)"}
                      >
                        {isAnchor ? "甲" : isValid ? "可" : idx + 1}
                      </text>
                    </g>
                  );
                })}
              </svg>
            ) : (
              <div className="space-y-2">
                {Array.from(
                  { length: locateMode === "row" ? rows : groups },
                  (_, rIdx) => {
                    const count = locateMode === "row" ? perRow : perGroup;
                    return (
                      <div key={rIdx} className="flex flex-wrap items-center gap-1.5">
                        <span className="w-12 text-2xs font-medium text-subtle">
                          第 {rIdx + 1} {locateMode === "row" ? "排" : "组"}
                        </span>
                        {Array.from({ length: count }, (_, cIdx) => {
                          const isAnchor = rIdx === 0 && cIdx === 0;
                          const isValid = rIdx === 0 && cIdx > 0;
                          return (
                            <span
                              key={cIdx}
                              className={cn(
                                "inline-flex size-7 items-center justify-center rounded-control border font-mono text-2xs font-bold",
                                isAnchor
                                  ? "border-accent bg-accent text-accent-ink"
                                  : isValid
                                    ? "border-positive bg-positive-soft text-positive"
                                    : "border-line bg-surface text-subtle",
                              )}
                            >
                              {isAnchor ? "甲" : isValid ? "可" : "·"}
                            </span>
                          );
                        })}
                      </div>
                    );
                  },
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-positive/40 bg-positive-soft/35 px-3 py-2.5 text-xs">
            <span className="font-mono text-sm font-bold tabular-nums text-positive">
              P = {locateCalc.frac}（{locateCalc.pct.toFixed(1)}%）
            </span>
            <span className="text-muted">{locateCalc.explain}</span>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["exact", "标准 n 次恰中 k 次"],
                ["bo3", "三局两胜（防末局陷阱）"],
                ["bo5", "五局三胜（防末局陷阱）"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMatchMode(id)}
                className={cn(
                  "min-h-[36px] rounded-control border px-2.5 py-1 text-2xs transition-colors",
                  matchMode === id
                    ? "border-mark bg-mark-soft font-medium text-mark"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <label className="space-y-1 rounded-control border border-accent/40 bg-accent-soft/25 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>单次/单局胜率 p</span>
                <strong className="font-mono tabular-nums text-accent">
                  {Math.round(pWin * 100)}%
                </strong>
              </span>
              <input
                type="range"
                min={0.1}
                max={0.9}
                step={0.05}
                value={pWin}
                onChange={(e) => setPWin(Number(e.target.value))}
                aria-label="调整单局胜率 p"
                className="w-full accent-accent"
              />
            </label>

            {matchMode === "exact" ? (
              <>
                <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                  <span className="flex justify-between text-muted">
                    <span>总试验次数 n</span>
                    <strong className="font-mono tabular-nums text-ink">{nTrials} 次</strong>
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={8}
                    step={1}
                    value={nTrials}
                    onChange={(e) => setNTrials(Number(e.target.value))}
                    aria-label="调整总试验次数 n"
                    className="w-full accent-accent"
                  />
                </label>
                <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
                  <span className="flex justify-between text-muted">
                    <span>目标命中次数 k</span>
                    <strong className="font-mono tabular-nums text-mark">{safeK} 次</strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={nTrials}
                    step={1}
                    value={safeK}
                    onChange={(e) => setKHits(Number(e.target.value))}
                    aria-label="调整命中次数 k"
                    className="w-full accent-accent"
                  />
                </label>
              </>
            ) : null}
          </div>

          {/* Probability bar chart */}
          <div className="space-y-2 rounded-control border border-line bg-surface-2/40 p-3">
            <p className="font-mono text-xs font-bold tabular-nums text-ink">
              {bernCalc.headline}
            </p>
            <div className="space-y-1.5">
              {bernCalc.dist.map((item) => {
                const label = "label" in item && item.label ? item.label : `k = ${item.k}`;
                const isTarget =
                  matchMode === "exact" ? item.k === safeK : label === "总胜率";
                return (
                  <div key={label} className="flex items-center gap-2 text-2xs font-mono">
                    <span className="w-16 shrink-0 text-right text-muted">{label}</span>
                    <div className="h-4 flex-1 overflow-hidden rounded bg-surface">
                      <div
                        className={cn(
                          "h-full rounded transition-[width] motion-reduce:transition-none",
                          isTarget ? "bg-accent" : "bg-mark/60",
                        )}
                        style={{ width: `${Math.max(2, item.prob * 100)}%` }}
                      />
                    </div>
                    <span
                      className={cn(
                        "w-14 shrink-0 tabular-nums",
                        isTarget ? "font-bold text-accent" : "text-muted",
                      )}
                    >
                      {(item.prob * 100).toFixed(1)}%
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="space-y-0.5 pt-1 text-2xs text-muted">
              {bernCalc.breakdown.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </div>

          <div className="rounded-control border border-warning/45 bg-warning-soft/35 px-3 py-2 text-xs leading-5 text-ink">
            {bernCalc.trap}
          </div>
        </div>
      )}
    </section>
  );
}
