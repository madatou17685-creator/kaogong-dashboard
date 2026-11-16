"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ProjectionResult } from "@kg/db";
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
}) {
  const [compositionOpen, setCompositionOpen] = useState(false);
  const scoreColumn = todayAction ? "lg:col-span-4" : "lg:col-span-6";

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
            "flex h-full flex-col rounded-card border border-line bg-surface p-5",
            scoreColumn,
          )}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="catalog-no">RPT-01 / 报告口径</p>
              <p className="mt-3 text-xs text-muted">预测分</p>
            </div>
            <Badge tone="neutral">报告原值</Badge>
          </div>

          <p
            className="mt-6 font-display text-5xl leading-none tracking-tight num text-ink xl:text-6xl"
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
          <p className="mt-auto border-t border-line pt-3 text-2xs leading-4 text-subtle">
            来源：粉笔报告快照；数值按报告原值保留 2 位。
          </p>
        </section>

        <section
          data-score-card="projection"
          aria-label="折算口径分数"
          className={cn(
            "flex h-full flex-col rounded-card border border-line bg-surface p-5",
            scoreColumn,
          )}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="catalog-no">PRJ-02 / 折算口径</p>
              <p className="mt-3 text-xs text-muted">江苏 A 折算分</p>
            </div>
            <Badge tone="accent">{formatInt(totalQuestions)} 题加权</Badge>
          </div>

          <p
            className="mt-6 font-display text-5xl leading-none tracking-tight num text-ink xl:text-6xl"
            title={projectionTitle}
          >
            {formatScore(projectionScore, 2)}
          </p>
          <p className="mt-3 text-xs text-muted">
            {blueprintName ?? "蓝图缺失"}
            <span className="mx-1.5 text-subtle">·</span>
            {totalQuestions ?? "—"} 题自算
          </p>
          <p className="mt-1 text-2xs leading-5 text-subtle">
            各模块 n 不同，不合计为总分样本
          </p>

          {projection ? (
            <button
              type="button"
              data-score-composition-toggle
              aria-expanded={compositionOpen}
              aria-controls="score-composition"
              onClick={() => setCompositionOpen((value) => !value)}
              className="tap-control mt-auto flex min-h-11 w-full items-center justify-between gap-3 border-t border-line pt-3 text-left text-xs text-accent transition-colors hover:text-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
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
                  "size-3.5 shrink-0 transition-transform motion-reduce:transition-none",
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
            <TodayActionPanel action={todayAction} />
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
