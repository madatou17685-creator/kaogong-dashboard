"use client";

import Link from "next/link";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  RotateCcw,
  XCircle,
} from "lucide-react";
import type { QbankSessionRecord } from "@kg/db";
import { padSetNo } from "@kg/qbank/client";
import type { QbankBenchmark, QbankStructureSpec } from "@kg/qbank/types";
import { formatClockSec } from "@/lib/qbank-adapter";
import { cn } from "@/lib/cn";

export interface QbankMockReportBreakdown {
  byMaterial: Array<{
    materialNo: number;
    title: string;
    total: number;
    answered: number;
    correct: number;
    durationSec: number;
    sourceExam: string;
  }>;
  byCategory: Array<{
    category: string;
    total: number;
    correct: number;
    durationSec: number;
  }>;
  slowQuestions: Array<{
    questionId: string;
    questionNo: number;
    category: string;
    questionType: string;
    durationSec: number;
    correct: boolean;
  }>;
  pitfallTotal: number;
  pitfallCorrect: number;
  delta: {
    delta: number;
    label: string;
    tone: "positive" | "negative" | "neutral";
  } | null;
}

export function QbankMockReport({
  bankKey,
  setNo,
  hasNextSet,
  structure,
  speedBudgetSec,
  benchmark,
  reportSession,
  reportBreakdown,
  onReviewWrongOnly,
  onReviewAll,
  onRestartSetup,
}: {
  bankKey: string;
  setNo: number;
  hasNextSet: boolean;
  structure?: QbankStructureSpec;
  speedBudgetSec: number;
  benchmark: QbankBenchmark | null;
  reportSession: QbankSessionRecord;
  reportBreakdown: QbankMockReportBreakdown;
  onReviewWrongOnly: () => void;
  onReviewAll: () => void;
  onRestartSetup: () => void;
}) {
  const isStandalone = structure?.kind === "standalone-sets";
  const hasRefAcc = structure?.hasReferenceAccuracy !== false;
  const showBenchmark =
    Boolean(benchmark) &&
    structure?.hasBenchmark !== false &&
    reportBreakdown.delta !== null;

  return (
    <section className="space-y-5">
      <div className="riso-card-active grid grid-cols-1 gap-5 p-6 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-5">
          <div className="flex items-center gap-2">
            <Award className="size-5 text-accent" aria-hidden />
            <span className="text-xs font-bold uppercase tracking-wider text-muted">
              模考战报
            </span>
          </div>
          <p className="font-mono text-5xl font-bold num text-ink">
            {reportSession.correctCount}
            <span className="text-xl font-medium text-muted">
              {" "}
              / {reportSession.totalQuestions}
            </span>
          </p>
          {showBenchmark && benchmark && reportBreakdown.delta ? (
            <p
              className={cn(
                "inline-flex items-center rounded-full border-2 border-line-strong px-3 py-1 font-mono text-xs font-bold num",
                reportBreakdown.delta.tone === "positive"
                  ? "bg-riso-mint text-riso-ink"
                  : "bg-riso-coral text-riso-ink",
              )}
            >
              对比花生均分 {benchmark.peanutAvgCorrect}：
              {reportBreakdown.delta.label}
            </p>
          ) : null}
          <p className="text-xs text-muted num">
            总用时 {formatClockSec(reportSession.elapsedSec)}
            {reportSession.timeLimitSec
              ? ` / 限时 ${formatClockSec(reportSession.timeLimitSec)}`
              : "（不限时）"}{" "}
            · 正确率{" "}
            {Math.round(
              (reportSession.correctCount / reportSession.totalQuestions) * 100,
            )}
            %
          </p>
        </div>

        <div className="flex flex-col justify-between gap-4 lg:col-span-7">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="riso-sheet p-3">
              <p className="text-2xs text-subtle">已作答 / 未作答</p>
              <p className="mt-1 font-mono text-lg font-bold num text-ink">
                {reportSession.answeredCount} /{" "}
                {reportSession.totalQuestions - reportSession.answeredCount}
              </p>
            </div>
            <div className="riso-sheet p-3">
              <p className="text-2xs text-subtle">
                {hasRefAcc ? "坑题命中率（<60%）" : "难题/重点题命中"}
              </p>
              <p className="mt-1 font-mono text-lg font-bold num text-ink">
                {reportBreakdown.pitfallCorrect}/{reportBreakdown.pitfallTotal}
              </p>
            </div>
            <div className="riso-sheet p-3">
              <p className="text-2xs text-subtle">平均每题耗时</p>
              <p className="mt-1 font-mono text-lg font-bold num text-ink">
                {Math.round(
                  reportSession.elapsedSec /
                    Math.max(1, reportSession.totalQuestions),
                )}
                s
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onReviewWrongOnly}
              className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-accent px-4 py-2 text-xs font-bold text-accent-ink hover:bg-accent-strong"
            >
              <XCircle className="size-3.5" aria-hidden />
              仅复盘错题
            </button>
            <button
              type="button"
              onClick={onReviewAll}
              className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-surface-2"
            >
              <CheckCircle2 className="size-3.5" aria-hidden />
              逐题复盘全部 {reportSession.totalQuestions} 题
            </button>
            <button
              type="button"
              onClick={onRestartSetup}
              className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              再刷一套模考
            </button>
            {hasNextSet ? (
              <Link
                href={`/qbank/${bankKey}/set/${setNo + 1}?mode=mock`}
                className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-mint px-4 py-2 text-xs font-bold text-riso-ink"
              >
                进入第 {padSetNo(setNo + 1)} 套模考
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            ) : null}
          </div>
        </div>
      </div>

      {isStandalone ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="riso-card space-y-3 p-4 lg:col-span-7">
            <h2 className="text-sm font-bold text-ink">
              按考点分类得分与耗时拆解
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line text-left text-subtle">
                    <th className="py-2 pr-3 font-medium">考点大类</th>
                    <th className="py-2 pr-3 text-right font-medium">得分</th>
                    <th className="py-2 pr-3 text-right font-medium">总耗时</th>
                    <th className="py-2 text-right font-medium">均耗时</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {reportBreakdown.byCategory.map((c) => {
                    const pct = Math.round((c.correct / c.total) * 100);
                    const avgSec = Math.round(c.durationSec / Math.max(1, c.total));
                    return (
                      <tr key={c.category}>
                        <td className="py-2.5 pr-3 font-semibold text-ink">
                          {c.category}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono font-bold num text-ink">
                          {c.correct}/{c.total}
                          <span className="ml-1 text-2xs font-normal text-muted">
                            ({pct}%)
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono num text-muted">
                          {formatClockSec(c.durationSec)}
                        </td>
                        <td
                          className={cn(
                            "py-2.5 text-right font-mono num",
                            avgSec > speedBudgetSec
                              ? "font-semibold text-negative"
                              : "text-muted",
                          )}
                        >
                          {avgSec}s
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="riso-card space-y-3 p-4 lg:col-span-5">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-ink">
              <Clock className="size-4 text-warning" aria-hidden />
              超时卡壳题（&gt; {speedBudgetSec}s）
            </h2>
            {reportBreakdown.slowQuestions.length === 0 ? (
              <p className="rounded-control border border-positive/30 bg-positive-soft px-3 py-3 text-xs text-positive">
                太稳了，本次模考没有超过 {speedBudgetSec}s 预算的卡壳题！
              </p>
            ) : (
              <div className="divide-y divide-line">
                {reportBreakdown.slowQuestions.map((sq) => (
                  <div
                    key={sq.questionId}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-bold num text-ink">
                        第 {sq.questionNo} 题
                      </span>
                      <span className="ml-2 text-2xs text-muted">
                        {sq.category} · {sq.questionType}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-2xs font-medium",
                          sq.correct
                            ? "border-positive/40 bg-positive-soft text-positive"
                            : "border-negative/40 bg-negative-soft text-negative",
                        )}
                      >
                        {sq.correct ? "答对" : "答错"}
                      </span>
                      <span className="font-mono text-xs font-bold num text-negative">
                        {sq.durationSec}s
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="riso-card space-y-3 p-4 lg:col-span-7">
            <h2 className="text-sm font-bold text-ink">
              四篇材料得分与耗时拆解
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-line text-left text-subtle">
                    <th className="py-2 pr-3 font-medium">材料</th>
                    <th className="py-2 pr-3 font-medium">真题出处</th>
                    <th className="py-2 pr-3 text-right font-medium">得分</th>
                    <th className="py-2 text-right font-medium">耗时</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {reportBreakdown.byMaterial.map((m) => (
                    <tr key={m.materialNo}>
                      <td className="py-2.5 pr-3 font-semibold text-ink">
                        {m.title}
                      </td>
                      <td className="py-2.5 pr-3 text-muted">
                        {m.sourceExam || "—"}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-bold num text-ink">
                        {m.correct}/{m.total}
                      </td>
                      <td className="py-2.5 text-right font-mono num text-muted">
                        {formatClockSec(m.durationSec)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="riso-card space-y-3 p-4 lg:col-span-5">
            <h2 className="text-sm font-bold text-ink">【题型分类】失分统计</h2>
            <div className="space-y-2">
              {reportBreakdown.byCategory.map((c) => {
                const pct = Math.round((c.correct / c.total) * 100);
                return (
                  <div key={c.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">{c.category}</span>
                      <span className="font-mono num text-muted">
                        {c.correct}/{c.total}（{pct}%）
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full border border-line bg-surface-2">
                      <div
                        className={cn(
                          "h-full transition-[width] motion-reduce:transition-none",
                          pct >= 70 ? "bg-positive" : "bg-riso-coral",
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
