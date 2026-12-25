"use client";

import { useState } from "react";
import { Gauge } from "lucide-react";
import { cn } from "@/lib/cn";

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

export function ZiliaofenxiRoundingLab() {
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
