"use client";

import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatScore } from "@/lib/format";
import {
  formatAccuracyPercent,
  normalizeScoreDelta,
  scoreScenario,
} from "@/lib/projection-scenario";
import type { ScenarioLine } from "@/lib/projection-scenario";

export interface ScenarioSimulatorProps {
  lines: ScenarioLine[];
  /** 当前折算分；来自服务端 projection，不随滑杆变化 */
  currentScore: number;
}

const SOURCE_LABEL: Record<ScenarioLine["source"], string> = {
  report: "报告口径",
  zero: "按 0",
  scenario: "情景假设",
};

/**
 * 折算分滑杆（T4.8 / 江苏A 7 行）。
 *
 * 纯客户端：只 import projection-scenario.ts（无 @kg/db），
 * 服务端把 projection.lines 的初始值和当前分传进来。
 *
 * 题量固定，只改正确率；分值 = Σ(q×acc)/Σq×100。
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

  const delta = normalizeScoreDelta(simulated.score - currentScore);
  const totalQuestions = simulated.totalQuestions;

  const update = (index: number, value: number): void => {
    setValues((prev) =>
      prev.map((item, i) => (i === index ? value : item)),
    );
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-[2px] overflow-hidden rounded-card border-2 border-line-strong bg-line shadow-card-sm sm:grid-cols-3">
        <div className="bg-surface px-4 py-4">
          <p className="text-xs font-semibold text-muted">当前折算分</p>
          <p className="mt-1.5 font-display text-2xl font-bold num text-ink">
            {formatScore(currentScore, 2)}
          </p>
          <p className="mt-1 font-mono text-xs num text-subtle">
            报告口径 · {totalQuestions} 题
          </p>
        </div>
        <div className="bg-surface px-4 py-4">
          <p className="text-xs font-semibold text-muted">模拟折算分</p>
          <p className="mt-1.5 font-display text-2xl font-bold num text-ink">
            {formatScore(simulated.score, 2)}
          </p>
          <p className="mt-1 font-mono text-xs num text-subtle">
            Σ 加权 {simulated.weightedCorrect.toFixed(2)} / {totalQuestions} 题
          </p>
        </div>
        <div className="bg-today-surface px-4 py-4">
          <p className="text-xs font-semibold text-today-muted">差值</p>
          <p
            className={cn(
              "mt-1.5 font-display text-2xl font-bold num",
              delta > 0
                ? "text-positive"
                : delta < 0
                  ? "text-negative"
                  : "text-today-ink",
            )}
          >
            {delta > 0 ? "+" : ""}
            {delta.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-today-muted">模拟 − 当前</p>
        </div>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        {lines.map((line, index) => {
          const value = values[index] ?? 0;
          const disabled = line.questionCount === 0;
          return (
            <div
              key={line.key}
              className={cn(
                "riso-card-sm px-4 py-3.5",
                disabled && "opacity-60",
              )}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink" title={line.label}>
                    {line.label}
                  </p>
                  <p className="mt-0.5 text-xs text-subtle">
                    {line.questionCount} 题 · {SOURCE_LABEL[line.source]}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-line-strong bg-riso-butter px-2.5 py-0.5 font-mono text-xs font-bold num text-riso-ink">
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
                className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-transparent disabled:cursor-not-allowed"
              />
              <div className="mt-1 flex justify-between font-mono text-2xs num text-subtle">
                <span>0%</span>
                <span>当前 {formatAccuracyPercent(line.accuracy, 2)}</span>
                <span>100%</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-line pt-3">
        <p className="max-w-2xl text-xs leading-5 text-subtle">
          共 {lines.length} 行 / {totalQuestions} 题；滑杆只改正确率，不改题量。
        </p>
        <button
          type="button"
          onClick={() =>
            setValues(
              lines.map((line) => Math.round(line.accuracy * 10000) / 100),
            )
          }
          className="riso-pill inline-flex h-8 items-center gap-1.5 bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink"
        >
          <RotateCcw className="size-3.5" aria-hidden />
          重置为当前
        </button>
      </div>
    </div>
  );
}
