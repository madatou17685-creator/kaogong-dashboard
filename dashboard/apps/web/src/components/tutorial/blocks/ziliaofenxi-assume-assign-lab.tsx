"use client";

import { useState } from "react";
import { Calculator, RefreshCw, RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";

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

export function ZiliaofenxiAssumeAssignLab() {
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
