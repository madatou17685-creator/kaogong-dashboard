"use client";

import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatScore } from "@/lib/format";
import {
  formatAccuracyPercent,
  scoreScenario,
} from "@/lib/projection-scenario";
import type { ScenarioLine } from "@/lib/projection-scenario";

export interface ScenarioSimulatorProps {
  lines: ScenarioLine[];
  /** 当前 A 方案折算分；来自服务端 projection，不随滑杆变化 */
  currentScore: number;
}

const SOURCE_LABEL: Record<ScenarioLine["source"], string> = {
  report: "报告口径",
  zero: "按 0",
  scenario: "情景假设",
};

/**
 * 8 行折算分滑杆（T4.8）。
 *
 * 纯客户端：只 import projection-scenario.ts（无 @kg/db），
 * 服务端把 8 行初始值和当前分传进来。
 *
 * 题量固定，只改正确率；分值 = Σ(q×acc)/90×100。
 */
export function ScenarioSimulator({
  lines,
  currentScore,
}: ScenarioSimulatorProps) {
  const [values, setValues] = useState<number[]>(() =>
    lines.map((line) => Math.round(line.accuracy * 10000) / 100),
  );

  const simulated = useMemo(() => {
    const next = lines.map((line, index) => ({
      ...line,
      accuracy: (values[index] ?? 0) / 100,
    }));
    return scoreScenario(next);
  }, [lines, values]);

  const delta = simulated.score - currentScore;
  const totalQuestions = simulated.totalQuestions;

  const update = (index: number, value: number): void => {
    setValues((prev) =>
      prev.map((item, i) => (i === index ? value : item)),
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-card border border-line bg-surface-2 px-3 py-3">
          <p className="text-xs text-muted">当前折算分（A 方案）</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">
            {formatScore(currentScore, 2)}
          </p>
          <p className="mt-1 text-[11px] text-subtle">
            数推 / 科推按 0
          </p>
        </div>
        <div className="rounded-card border border-line bg-surface-2 px-3 py-3">
          <p className="text-xs text-muted">模拟折算分</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">
            {formatScore(simulated.score, 2)}
          </p>
          <p className="mt-1 text-[11px] tabular-nums text-subtle">
            Σ 加权 {simulated.weightedCorrect.toFixed(2)} / {totalQuestions} 题
          </p>
        </div>
        <div className="rounded-card border border-line bg-surface-2 px-3 py-3">
          <p className="text-xs text-muted">差值</p>
          <p
            className={cn(
              "mt-1 text-2xl font-semibold tabular-nums",
              delta > 0
                ? "text-positive"
                : delta < 0
                  ? "text-negative"
                  : "text-ink",
            )}
          >
            {delta > 0 ? "+" : ""}
            {delta.toFixed(2)}
          </p>
          <p className="mt-1 text-[11px] text-subtle">模拟 − 当前</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {lines.map((line, index) => {
          const value = values[index] ?? 0;
          const disabled = line.questionCount === 0;
          return (
            <div
              key={line.key}
              className={cn(
                "rounded-card border border-line bg-surface-2 px-3 py-3",
                disabled && "opacity-60",
              )}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm text-ink" title={line.label}>
                    {line.label}
                  </p>
                  <p className="mt-0.5 text-[11px] text-subtle">
                    {line.questionCount} 题 · {SOURCE_LABEL[line.source]}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-sm tabular-nums text-accent">
                  {value.toFixed(2)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={0.1}
                value={value}
                disabled={disabled}
                onChange={(event) => update(index, Number(event.target.value))}
                aria-label={`${line.label} 正确率`}
                className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-surface accent-accent disabled:cursor-not-allowed"
              />
              <div className="mt-1 flex justify-between text-[10px] tabular-nums text-subtle">
                <span>0%</span>
                <span>当前 {formatAccuracyPercent(line.accuracy, 2)}</span>
                <span>100%</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <p className="max-w-2xl text-xs leading-5 text-subtle">
          滑杆只改正确率，不改题量：数学 10、数推 5、判断（除科推）20、科推 5。
          把数学从 40.54% 拉到 55%，只影响 10 题，差值约 +1.61，不是 +2~3。
        </p>
        <button
          type="button"
          onClick={() =>
            setValues(
              lines.map((line) => Math.round(line.accuracy * 10000) / 100),
            )
          }
          className="inline-flex items-center gap-1 rounded-[6px] border border-line px-2.5 py-1.5 text-xs text-muted transition-colors hover:text-ink"
        >
          <RotateCcw className="size-3" aria-hidden />
          重置为当前
        </button>
      </div>
    </div>
  );
}
