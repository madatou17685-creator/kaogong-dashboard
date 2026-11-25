"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ProjectionResult } from "@kg/db";
import { resolveExamPresetByName } from "@kg/db/exam-presets";
import { ScoreComposition } from "@/components/score-composition";
import { TodayActionPanel } from "@/components/today-action";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import {
  formatDate,
  formatInt,
  formatScore,
} from "@/lib/format";
import { formatReportSample } from "@/lib/score-provenance";
import type { TodayAction } from "@/lib/today-action";

interface ReportSample {
  exerciseCount: number | null;
  answerCount: number | null;
  correctCount: number | null;
}

export function ScoreBoard({
  forecast,
  forecastTitle,
  quizName,
  capturedAt,
  reportSample,
  projectionScore,
  projectionTitle,
  blueprintName,
  totalQuestions,
  projection,
  todayAction,
  secondaryActions = [],
  daysLeft = null,
}: {
  forecast: number | null;
  forecastTitle: string;
  quizName: string | null;
  capturedAt: number | null;
  reportSample: ReportSample | null;
  projectionScore: number | null;
  projectionTitle: string;
  blueprintName: string | null;
  totalQuestions: number | null;
  projection: ProjectionResult | null;
  todayAction: TodayAction | null;
  secondaryActions?: readonly TodayAction[];
  daysLeft?: number | null;
}) {
  const [compositionOpen, setCompositionOpen] = useState(false);
  const [scoringMode, setScoringMode] = useState<"equal" | "weighted">("equal");
  const scoreColumn = todayAction ? "lg:col-span-4" : "lg:col-span-6";
  const preset = resolveExamPresetByName(blueprintName);
  const displayProjectionScore =
    scoringMode === "weighted" && projection
      ? projection.estimatedWeightedScore
      : projectionScore;
  const projectionLabel = blueprintName ? `${preset.shortLabel} 折算分` : "蓝图折算分";

  return (
    <div className="space-y-4">
      <div
        data-score-board
        className="grid gap-4 lg:grid-cols-12 lg:items-stretch"
      >
        <section
          data-score-card="report"
          aria-label="报告口径分数"
          className={cn(
            "flex h-full flex-col rounded-card border border-line bg-surface p-6 shadow-card",
            scoreColumn,
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted">预测分</p>
            <Badge tone="neutral">报告原值</Badge>
          </div>

          <p
            className="mt-5 font-display text-5xl font-normal leading-none tracking-tight num text-ink xl:text-[3.5rem]"
            title={
              forecast === null
                ? forecastTitle
                : `${forecastTitle}（报告原值，页面四舍五入到 2 位）`
            }
          >
            {formatScore(forecast, 2)}
          </p>
          <p className="mt-3 text-xs text-muted">
            报告口径
            <span className="mx-1.5 text-subtle">·</span>
            {quizName ?? "报告快照缺失"}
          </p>
          <p className="mt-1 text-2xs num leading-5 text-subtle">
            {reportSample === null
              ? "报告快照缺失"
              : formatReportSample(reportSample)}
            <span className="mx-1">·</span>
            快照 {formatDate(capturedAt)}
          </p>
          <p className="mt-auto border-t border-line pt-3.5 text-2xs leading-4 text-subtle">
            来源：粉笔报告快照；数值按报告原值保留 2 位。
          </p>
        </section>

        <section
          data-score-card="projection"
          aria-label="折算口径分数"
          className={cn(
            "flex h-full flex-col rounded-card border border-line bg-surface p-6 shadow-card",
            scoreColumn,
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted">{projectionLabel}</p>
            <div className="flex items-center gap-1.5">
              {projection ? (
                <div
                  role="group"
                  aria-label="折算分口径切换"
                  className="inline-flex rounded-control border border-line bg-surface-2/70 p-0.5 text-2xs"
                >
                  <button
                    type="button"
                    onClick={() => setScoringMode("equal")}
                    aria-pressed={scoringMode === "equal"}
                    className={cn(
                      "rounded-[5px] px-2 py-0.5 transition-[color,background-color,box-shadow] duration-[150ms]",
                      scoringMode === "equal"
                        ? "bg-surface font-medium text-ink shadow-control"
                        : "text-muted hover:text-ink",
                    )}
                  >
                    等权
                  </button>
                  <button
                    type="button"
                    onClick={() => setScoringMode("weighted")}
                    aria-pressed={scoringMode === "weighted"}
                    className={cn(
                      "rounded-[5px] px-2 py-0.5 transition-[color,background-color,box-shadow] duration-[150ms]",
                      scoringMode === "weighted"
                        ? "bg-surface font-medium text-ink shadow-control"
                        : "text-muted hover:text-ink",
                    )}
                  >
                    估算加权
                  </button>
                </div>
              ) : null}
              <Badge tone="accent">{formatInt(totalQuestions)} 题</Badge>
            </div>
          </div>

          <p
            className="mt-5 font-display text-5xl font-normal leading-none tracking-tight num text-ink xl:text-[3.5rem]"
            title={
              scoringMode === "weighted" && projection
                ? projection.estimatedWeightNote
                : projectionTitle
            }
          >
            {formatScore(displayProjectionScore, 2)}
          </p>
          <p className="mt-3 text-xs text-muted">
            {blueprintName ?? "蓝图缺失"}
            <span className="mx-1.5 text-subtle">·</span>
            {totalQuestions ?? "—"} 题{scoringMode === "weighted" ? "估算加权" : "自算"}
          </p>
          <p className="mt-1 text-2xs leading-5 text-subtle">
            {scoringMode === "weighted" && projection
              ? projection.estimatedWeightNote
              : "各模块 n 不同，不合计为总分样本"}
          </p>

          {projection ? (
            <button
              type="button"
              data-score-composition-toggle
              aria-expanded={compositionOpen}
              aria-controls="score-composition"
              onClick={() => setCompositionOpen((value) => !value)}
              className="tap-control mt-auto flex min-h-10 w-full items-center justify-between gap-3 border-t border-line pt-3.5 text-left text-xs font-medium text-accent transition-colors hover:text-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <span>
                {compositionOpen ? "收起构成" : "查看构成"} ·{" "}
                {projection.lines.length} 行 /{" "}
                <span className="num">
                  {formatInt(projection.totalQuestions)}
                </span>{" "}
                题
              </span>
              <ChevronDown
                className={cn(
                  "size-3.5 shrink-0 transition-transform duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                  compositionOpen && "rotate-180",
                )}
                aria-hidden
              />
            </button>
          ) : (
            <p className="mt-auto border-t border-line pt-3 text-2xs text-subtle">
              蓝图缺失，无法展开构成。
            </p>
          )}
        </section>

        {todayAction ? (
          <div className="hidden lg:flex lg:col-span-4">
            <TodayActionPanel
              action={todayAction}
              secondaryActions={secondaryActions}
              daysLeft={daysLeft}
            />
          </div>
        ) : null}
      </div>

      {compositionOpen && projection ? (
        <div id="score-composition">
          <ScoreComposition projection={projection} />
        </div>
      ) : null}
    </div>
  );
}
