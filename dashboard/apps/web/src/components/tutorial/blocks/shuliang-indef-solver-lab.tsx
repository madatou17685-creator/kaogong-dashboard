"use client";

import { useMemo, useState } from "react";
import { Calculator } from "lucide-react";
import { cn } from "@/lib/cn";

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

export function ShuliangIndefSolverLab() {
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
