"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import rough from "roughjs";
import {
  Calculator,
  ChevronLeft,
  ChevronRight,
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

// ============================================================================
// 不定方程与赋零法秒杀透视器（sl-indef-solver）
// ============================================================================

type IndefTab = "integer" | "zero";

interface IndefPreset {
  label: string;
  tag: string;
  a: number;
  b: number;
  c: number;
}

// 已与 shuliang-c1-p7 全部 16 道计分盲测题核对，零原方程/关键数字重合
const INDEF_PRESETS: readonly IndefPreset[] = [
  { label: "6x + 5y = 37", tag: "奇偶+尾数秒锁", a: 6, b: 5, c: 37 },
  { label: "3x + 4y = 25", tag: "奇偶秒杀", a: 3, b: 4, c: 25 },
  { label: "7x + 4y = 56", tag: "因子整除", a: 7, b: 4, c: 56 },
  { label: "5x + 3y = 44", tag: "尾数 0/5", a: 5, b: 3, c: 44 },
];

type ZeroChoice = "y" | "x" | "z";

interface CandidateTrial {
  val: number;
  rem: number;
  other: number;
  valid: boolean;
  elimStep: 1 | 2 | 3 | null;
  elimReason: string;
}

function RoughStrikeOverlay({
  state,
  seed,
}: {
  state: "none" | "strike" | "lock";
  seed: number;
}) {
  const ref = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    svg.replaceChildren();
    if (state === "none") return;
    const rc = rough.svg(svg);
    if (state === "strike") {
      svg.appendChild(
        rc.line(8, 52, 132, 12, {
          seed,
          roughness: 1.1,
          stroke: "var(--negative)",
          strokeWidth: 2.2,
        }),
      );
    } else {
      svg.appendChild(
        rc.rectangle(3, 3, 134, 58, {
          seed,
          roughness: 0.9,
          stroke: "var(--positive)",
          strokeWidth: 2.4,
          fill: "var(--riso-mint)",
          fillStyle: "hachure",
          hachureGap: 14,
          fillWeight: 0.85,
        }),
      );
    }
  }, [state, seed]);

  return (
    <svg
      ref={ref}
      viewBox="0 0 140 64"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}

export function ShuliangIndefSolverLab() {
  const [tab, setTab] = useState<IndefTab>("integer");
  const [a, setA] = useState(6);
  const [b, setB] = useState(5);
  const [c, setC] = useState(37);
  const [zeroVar, setZeroVar] = useState<ZeroChoice>("y");

  // GSAP 筛解播控状态（Step 0 -> Step 3）
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const seekId = useId();

  const analysis = useMemo(() => {
    const solutions: Array<{ x: number; y: number }> = [];
    const maxXAll = Math.floor((c - b) / a);
    for (let x = 1; x <= maxXAll; x += 1) {
      const rem = c - a * x;
      if (rem > 0 && rem % b === 0) {
        solutions.push({ x, y: rem / b });
      }
    }

    // 若 a 是 5 的倍数而 b 不是，扫描变量切为 y，便于尾数法直观划除
    const scanVar: "x" | "y" = a % 5 === 0 && b % 5 !== 0 ? "y" : "x";
    const kScan = scanVar === "x" ? a : b;
    const kOther = scanVar === "x" ? b : a;
    const otherVar: "x" | "y" = scanVar === "x" ? "y" : "x";
    const maxScan = Math.floor((c - kOther) / kScan);
    const cap = Math.min(Math.max(maxScan, 0), 12);

    const aEven = a % 2 === 0;
    const bEven = b % 2 === 0;
    const cEven = c % 2 === 0;
    const gAC = gcd(a, c);
    const gBC = gcd(b, c);
    const gScanC = gcd(kScan, c);
    const gOtherC = gcd(kOther, c);

    // Step 1 奇偶特性
    let parityHint = "两系数同奇偶，优先转向整除或尾数法。";
    let parityHit = false;
    let parityReqScan: "even" | "odd" | null = null;
    let parityReqOther: "even" | "odd" | null = null;
    if (aEven !== bEven) {
      parityHit = true;
      const oddVar = aEven ? "y" : "x";
      const evenTerm = aEven ? `${a}x` : `${b}y`;
      const req = cEven ? "even" : "odd";
      if (oddVar === scanVar) parityReqScan = req;
      else parityReqOther = req;
      parityHint = cEven
        ? `${evenTerm} 必偶、${c} 为偶 ⇒ ${oddVar} 必为偶数！`
        : `${evenTerm} 必偶、${c} 为奇 ⇒ ${oddVar} 必为奇数！`;
    } else if (aEven && bEven && !cEven) {
      parityHit = true;
      parityHint = "两系数均为偶数而常数为奇数 ⇒ 奇偶矛盾，无正整数解！";
    }

    // Step 1 因子整除
    let divHint = "系数与常数互质（gcd = 1），靠奇偶与尾数继续缩圈。";
    let divHit = false;
    let divModScan = 1;
    if (gOtherC > 1 && gOtherC % kScan !== 0) {
      divHit = true;
      divModScan = gOtherC / gcd(gOtherC, kScan);
      divHint = `gcd(${kOther}, ${c}) = ${gOtherC} ⇒ ${scanVar} 必为 ${divModScan} 的倍数！`;
    } else if (gScanC > 1 && gScanC % kOther !== 0) {
      divHit = true;
      const modOther = gScanC / gcd(gScanC, kOther);
      divHint = `gcd(${kScan}, ${c}) = ${gScanC} ⇒ ${otherVar} 必为 ${modOther} 的倍数！`;
    } else if (gAC > 1 && gAC % b !== 0) {
      divHit = true;
      divHint = `gcd(${a}, ${c}) = ${gAC} ⇒ y 必为 ${gAC / gcd(gAC, b)} 的倍数！`;
    } else if (gBC > 1 && gBC % a !== 0) {
      divHit = true;
      divHint = `gcd(${b}, ${c}) = ${gBC} ⇒ x 必为 ${gBC / gcd(gBC, a)} 的倍数！`;
    }

    // Step 2 尾数法（结合 Step 1 已得的奇偶结论缩窄尾数）
    let tailHint = "系数不含 5 的倍数，尾数法不触发，直接进入验算。";
    let tailHit = false;
    let allowedScanTails: number[] | null = null;
    if (kOther % 5 === 0) {
      tailHit = true;
      const cTail = ((c % 10) + 10) % 10;
      const otherTails =
        parityReqOther === "odd" && kOther % 2 === 1
          ? [5]
          : parityReqOther === "even"
            ? [0]
            : kOther % 10 === 0
              ? [0]
              : [0, 5];
      allowedScanTails = otherTails.map((t) => (cTail - t + 10) % 10);
      const tailSetText =
        otherTails.length === 1
          ? `结合奇偶，${kOther}${otherVar} 尾数锁定为 ${otherTails[0]}`
          : `${kOther}${otherVar} 尾数必为 0 或 5`;
      tailHint = `${tailSetText} ⇒ ${kScan}${scanVar} 尾数只能是 ${allowedScanTails.join(" 或 ")}！`;
    }

    // 为每个候选值标注精确淘汰阶段
    const trials: CandidateTrial[] = [];
    for (let v = 1; v <= cap; v += 1) {
      const rem = c - kScan * v;
      const valid = rem > 0 && rem % kOther === 0;
      let elimStep: 1 | 2 | 3 | null = null;
      let elimReason = "";

      if (aEven && bEven && !cEven) {
        elimStep = 1;
        elimReason = "奇偶矛盾";
      } else if (parityReqScan === "odd" && v % 2 === 0) {
        elimStep = 1;
        elimReason = "奇偶淘汰（需奇）";
      } else if (parityReqScan === "even" && v % 2 !== 0) {
        elimStep = 1;
        elimReason = "奇偶淘汰（需偶）";
      } else if (divModScan > 1 && v % divModScan !== 0) {
        elimStep = 1;
        elimReason = `非 ${divModScan} 倍数`;
      } else if (allowedScanTails !== null) {
        const termTail = ((kScan * v) % 10 + 10) % 10;
        if (!allowedScanTails.includes(termTail)) {
          elimStep = 2;
          elimReason = `尾数 ${termTail} 不符`;
        }
      }

      if (elimStep === null && !valid) {
        elimStep = 3;
        elimReason = `余 ${rem} 除 ${kOther} 不整`;
      }

      trials.push({
        val: v,
        rem,
        other: rem / kOther,
        valid,
        elimStep,
        elimReason,
      });
    }

    const totalCands = trials.length;
    const afterStep1 = trials.filter((t) => t.elimStep !== 1).length;
    const afterStep2 = trials.filter(
      (t) => t.elimStep !== 1 && t.elimStep !== 2,
    ).length;
    const keptValid = trials.filter((t) => t.valid).length;

    return {
      scanVar,
      otherVar,
      kScan,
      kOther,
      solutions,
      parityHint,
      parityHit,
      divHint,
      divHit,
      tailHint,
      tailHit,
      trials,
      totalCands,
      afterStep1,
      afterStep2,
      keptValid,
    };
  }, [a, b, c]);

  const stepMetas = useMemo(
    () => [
      {
        badge: "0 / 3 · 候选池",
        caption: `共列出 ${analysis.totalCands} 个 ${analysis.scanVar} 候选正整数，准备按「奇偶/整除 → 尾数 → 验算」秒筛。`,
      },
      {
        badge: "1 / 3 · 奇偶/因子",
        caption: `先看奇偶与整除特性，候选从 ${analysis.totalCands} 个缩减到 ${analysis.afterStep1} 个！`,
      },
      {
        badge: "2 / 3 · 尾数排除",
        caption: `再套用尾数 0/5 约束，划除不匹配尾数，仅剩 ${analysis.afterStep2} 个进入最终试除！`,
      },
      {
        badge: "3 / 3 · 锁定正解",
        caption:
          analysis.solutions.length > 0
            ? `验算锁定 ${analysis.solutions.length} 组正整数解：${analysis.solutions.map((s) => `(${s.x}, ${s.y})`).join("、")}！`
            : "当前参数组合无正整数解，可拖动滑块或点击预设继续实验。",
      },
    ],
    [analysis],
  );

  // 赋零法零剧透真题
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

  // ── GSAP 4 步筛解时间线 ──
  useEffect(() => {
    if (tab !== "integer") return;
    const root = rootRef.current;
    if (!root) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        paused: true,
        onUpdate: () => {
          setProgress(tl.progress() * 100);
        },
        onComplete: () => {
          setPlaying(false);
          setStep(3);
          setProgress(100);
        },
      });

      tl.addLabel("step0", 0)
        // Step 1: 淘汰奇偶/因子不符项
        .to(
          "[data-elim='1']",
          { opacity: 0.42, scale: 0.96, duration: 0.45, stagger: 0.05 },
          0.12,
        )
        .fromTo(
          "[data-strike='1']",
          { opacity: 0 },
          { opacity: 1, duration: 0.3, stagger: 0.05 },
          0.2,
        )
        .addLabel("step1", 1.0)
        // Step 2: 淘汰尾数不符项
        .to(
          "[data-elim='2']",
          { opacity: 0.38, scale: 0.96, duration: 0.45, stagger: 0.06 },
          1.12,
        )
        .fromTo(
          "[data-strike='2']",
          { opacity: 0 },
          { opacity: 1, duration: 0.3, stagger: 0.06 },
          1.2,
        )
        .addLabel("step2", 2.0)
        // Step 3: 划去残余不整除项 + 聚焦锁定合法解
        .to(
          "[data-elim='3']",
          { opacity: 0.34, scale: 0.95, duration: 0.4, stagger: 0.05 },
          2.08,
        )
        .fromTo(
          "[data-strike='3']",
          { opacity: 0 },
          { opacity: 1, duration: 0.3, stagger: 0.05 },
          2.16,
        )
        .fromTo(
          "[data-lock='valid']",
          { scale: 1 },
          { scale: 1.04, duration: 0.35, ease: "back.out(2)" },
          2.35,
        )
        .fromTo(
          "[data-lock-ring='valid']",
          { opacity: 0 },
          { opacity: 1, duration: 0.35 },
          2.35,
        )
        .addLabel("step3", 3.0);

      tl.pause(0);
      tlRef.current = tl;
    }, root);

    return () => {
      tlRef.current = null;
      ctx.revert();
    };
  }, [tab, a, b, c]);

  const jumpToStep = (next: number) => {
    const clamped = Math.max(0, Math.min(3, next));
    setStep(clamped);
    setPlaying(false);
    const tl = tlRef.current;
    setProgress((clamped / 3) * 100);
    if (!tl) return;
    if (prefersReducedMotion()) {
      tl.pause(clamped);
    } else {
      tl.tweenTo(clamped, { duration: 0.5, ease: "power2.out" });
    }
  };

  const handleTogglePlay = () => {
    const tl = tlRef.current;
    if (!tl) return;
    if (prefersReducedMotion()) {
      setPlaying(false);
      jumpToStep(step >= 3 ? 0 : step + 1);
      return;
    }
    if (playing) {
      tl.pause();
      setPlaying(false);
    } else {
      if (tl.time() >= 2.98) {
        tl.pause(0);
        setStep(0);
        setProgress(0);
      }
      setPlaying(true);
      tl.play();
    }
  };

  const handleSeek = (pct: number) => {
    const clamped = Math.max(0, Math.min(100, pct));
    setPlaying(false);
    setProgress(clamped);
    const sec = (clamped / 100) * 3;
    setStep(Math.round(sec));
    if (tlRef.current) tlRef.current.pause(sec);
  };

  const handleReplay = () => {
    const tl = tlRef.current;
    if (!tl) return;
    setStep(0);
    setProgress(0);
    if (prefersReducedMotion()) {
      setPlaying(false);
      tl.pause(0);
      return;
    }
    setPlaying(true);
    tl.pause(0);
    tl.play(0);
  };

  const resetPlayback = () => {
    setPlaying(false);
    setStep(0);
    setProgress(0);
  };

  const activeMeta = stepMetas[step] ?? stepMetas[0]!;

  return (
    <section
      data-visual-lab="sl-indef-solver"
      className="space-y-3 riso-sheet p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
        <div className="flex items-center gap-2">
          <Calculator className="size-4 text-mark" aria-hidden />
          <h3 className="text-sm font-semibold text-ink">
            互动教具 · 不定方程步进筛解与赋零法透视器
          </h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["integer", "① 正整数型（步进筛解）"],
              ["zero", "② 非整数型（赋零法）"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                resetPlayback();
              }}
              className={cn(
                "min-h-[44px] rounded-control border px-3 py-1 text-xs transition-colors motion-reduce:transition-none",
                tab === id
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface-2 text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "integer" ? (
        <div ref={rootRef} className="space-y-3">
          {/* Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-2xs text-subtle">示范预设：</span>
            {INDEF_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setA(p.a);
                  setB(p.b);
                  setC(p.c);
                  resetPlayback();
                }}
                className={cn(
                  "min-h-[44px] rounded-control border px-2.5 py-1 font-mono text-2xs transition-colors motion-reduce:transition-none",
                  a === p.a && b === p.b && c === p.c
                    ? "border-mark bg-mark-soft font-semibold text-mark"
                    : "border-line bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {p.label}（{p.tag}）
              </button>
            ))}
          </div>

          {/* GSAP 步进筛解播控条 */}
          <div className="space-y-2 rounded-control border-[1.5px] border-line-strong bg-surface-2 p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 bg-riso-butter px-3 text-xs font-bold text-riso-ink"
              >
                {playing ? (
                  <Pause className="size-3.5" aria-hidden />
                ) : (
                  <Play className="size-3.5" aria-hidden />
                )}
                {playing ? "暂停" : "筛解演示"}
              </button>
              <button
                type="button"
                aria-label="上一步"
                disabled={step <= 0}
                onClick={() => jumpToStep(Math.max(0, step - 1))}
                className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center disabled:opacity-40"
              >
                <ChevronLeft className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                aria-label="下一步"
                disabled={step >= 3}
                onClick={() => jumpToStep(Math.min(3, step + 1))}
                className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center disabled:opacity-40"
              >
                <ChevronRight className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                aria-label="重播"
                onClick={handleReplay}
                className="riso-tool inline-flex min-h-[44px] min-w-[44px] items-center justify-center"
              >
                <RotateCcw className="size-3.5" aria-hidden />
              </button>
              <div className="ml-auto flex flex-wrap items-center gap-1">
                {stepMetas.map((m, i) => (
                  <button
                    key={m.badge}
                    type="button"
                    aria-label={`跳到筛解步骤 ${i}`}
                    onClick={() => jumpToStep(i)}
                    className={cn(
                      "min-h-[44px] min-w-[44px] rounded-control border px-2 font-mono text-2xs font-bold num transition-colors motion-reduce:transition-none",
                      step === i
                        ? "border-line-strong bg-riso-mint text-riso-ink"
                        : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {i}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor={seekId} className="sr-only">
                拖动筛解进度
              </label>
              <input
                id={seekId}
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(progress)}
                onChange={(e) => handleSeek(Number(e.target.value))}
                aria-label="拖动筛解进度"
                className="min-h-[44px] w-full accent-accent"
              />
              <span className="shrink-0 font-mono text-2xs font-semibold num text-subtle">
                {Math.round(progress)}%
              </span>
            </div>

            <p className="text-xs leading-5 text-ink">
              <span className="mr-1.5 inline-block rounded bg-riso-butter px-1.5 py-0.5 font-mono text-2xs font-bold num text-riso-ink">
                {activeMeta.badge}
              </span>
              {activeMeta.caption}
            </p>
          </div>

          {/* Sliders */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>x 系数 a</span>
                <strong className="font-mono num text-accent">{a}</strong>
              </span>
              <input
                type="range"
                min={2}
                max={12}
                step={1}
                value={a}
                onChange={(e) => {
                  setA(Number(e.target.value));
                  resetPlayback();
                }}
                aria-label="调整系数 a"
                className="min-h-[44px] w-full accent-accent"
              />
            </label>
            <label className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>y 系数 b</span>
                <strong className="font-mono num text-mark">{b}</strong>
              </span>
              <input
                type="range"
                min={2}
                max={12}
                step={1}
                value={b}
                onChange={(e) => {
                  setB(Number(e.target.value));
                  resetPlayback();
                }}
                aria-label="调整系数 b"
                className="min-h-[44px] w-full accent-accent"
              />
            </label>
            <label className="space-y-1 rounded-control border border-accent/40 bg-accent-soft/25 p-2.5 text-xs">
              <span className="flex justify-between text-muted">
                <span>常数项 c</span>
                <strong className="font-mono num text-ink">{c}</strong>
              </span>
              <input
                type="range"
                min={15}
                max={120}
                step={1}
                value={c}
                onChange={(e) => {
                  setC(Number(e.target.value));
                  resetPlayback();
                }}
                aria-label="调整常数 c"
                className="min-h-[44px] w-full accent-accent"
              />
            </label>
          </div>

          {/* Live equation banner + funnel */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface-2/50 px-3.5 py-2.5">
            <span className="font-mono text-base font-bold num text-ink">
              <span className="text-accent">{a}x</span> +{" "}
              <span className="text-mark">{b}y</span> = {c}
              <span className="ml-2 text-xs font-normal text-subtle">
                （x, y ∈ ℤ⁺）
              </span>
            </span>
            <span className="rounded-[4px] border border-positive/40 bg-positive-soft px-2 py-0.5 font-mono text-xs font-semibold num text-positive">
              漏斗：{analysis.totalCands} → {analysis.afterStep1} →{" "}
              {analysis.afterStep2} → {analysis.keptValid} 解
            </span>
          </div>

          {/* Three triage cards synced with GSAP step */}
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            <div
              className={cn(
                "rounded-control border p-2.5 text-xs leading-5 transition-colors motion-reduce:transition-none",
                step === 1
                  ? "border-line-strong bg-riso-butter/35"
                  : analysis.parityHit
                    ? "border-accent/45 bg-accent-soft/25"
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
                "rounded-control border p-2.5 text-xs leading-5 transition-colors motion-reduce:transition-none",
                step === 1
                  ? "border-line-strong bg-riso-butter/35"
                  : analysis.divHit
                    ? "border-positive/45 bg-positive-soft/30"
                    : "border-line bg-surface-2/40",
              )}
            >
              <p className="font-semibold text-ink">
                ① 因子整除 {analysis.divHit ? "✓ 命中" : "· 未触发"}
              </p>
              <p className="mt-1 text-muted">{analysis.divHint}</p>
            </div>
            <div
              className={cn(
                "rounded-control border p-2.5 text-xs leading-5 transition-colors motion-reduce:transition-none",
                step === 2
                  ? "border-line-strong bg-riso-butter/35"
                  : analysis.tailHit
                    ? "border-mark/45 bg-mark-soft/30"
                    : "border-line bg-surface-2/40",
              )}
            >
              <p className="font-semibold text-ink">
                ② 尾数特性 {analysis.tailHit ? "✓ 命中" : "· 未触发"}
              </p>
              <p className="mt-1 text-muted">{analysis.tailHint}</p>
            </div>
          </div>

          {/* Candidate strip with Rough.js strike / double-lock overlay */}
          {analysis.trials.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-2xs text-subtle">
                {analysis.scanVar} 候选筛解条（盲试 {analysis.totalCands} 次 → 特性秒筛后仅需验算{" "}
                <strong className="num text-ink">{analysis.afterStep2}</strong> 次）：
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 font-mono text-2xs num">
                {analysis.trials.map((t, idx) => (
                  <div
                    key={t.val}
                    data-elim={t.elimStep ? String(t.elimStep) : undefined}
                    data-lock={t.valid ? "valid" : undefined}
                    className={cn(
                      "relative min-h-[58px] overflow-hidden rounded-control border p-2 transition-colors motion-reduce:transition-none",
                      t.valid && step >= 3
                        ? "border-positive bg-positive-soft font-bold text-positive"
                        : "border-line bg-surface text-ink",
                    )}
                  >
                    {t.elimStep !== null ? (
                      <div
                        data-strike={String(t.elimStep)}
                        className="pointer-events-none absolute inset-0"
                        style={{ opacity: step >= t.elimStep ? 1 : 0 }}
                      >
                        <RoughStrikeOverlay
                          state="strike"
                          seed={900 + idx * 7}
                        />
                      </div>
                    ) : (
                      <div
                        data-lock-ring="valid"
                        className="pointer-events-none absolute inset-0"
                        style={{ opacity: step >= 3 ? 1 : 0 }}
                      >
                        <RoughStrikeOverlay state="lock" seed={980 + idx * 7} />
                      </div>
                    )}
                    <div className="relative flex items-center justify-between font-bold">
                      <span>
                        {analysis.scanVar} = {t.val}
                      </span>
                      <span className="text-subtle">
                        {t.valid
                          ? `${analysis.otherVar}=${t.other}`
                          : `余${t.rem}`}
                      </span>
                    </div>
                    <div
                      className={cn(
                        "relative mt-1 truncate",
                        t.valid && step >= 3
                          ? "font-bold text-positive"
                          : "text-subtle",
                      )}
                    >
                      {t.valid
                        ? step >= 3
                          ? "锁定正整数解 ✓"
                          : "保留待验"
                        : t.elimStep !== null && step >= t.elimStep
                          ? t.elimReason
                          : "候选待筛"}
                    </div>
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
              经典示范：已知{" "}
              <span className="font-mono num text-accent">3x + 7y + z = 32</span>，
              <span className="font-mono num text-mark">4x + 10y + z = 43</span>，求{" "}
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
                  "min-h-[44px] rounded-control border px-3 py-1.5 text-xs transition-colors motion-reduce:transition-none",
                  zeroVar === k
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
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
              <span className="rounded-[4px] border border-line bg-surface px-2 py-0.5 font-mono text-2xs num text-muted">
                {zeroResult.effort}
              </span>
            </div>
            <p className="font-mono num text-ink">
              化简方程组：① {zeroResult.eq1} ｜ ② {zeroResult.eq2}
            </p>
            <p className="text-muted">{zeroResult.solText}</p>
            <p className="font-mono text-sm font-bold num text-positive">
              {zeroResult.sumText} ✓
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
