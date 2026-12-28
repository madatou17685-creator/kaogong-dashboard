"use client";

import { Layers, Play } from "lucide-react";
import type { QbankSessionRecord } from "@kg/db";
import {
  formatPeanutDelta,
  formatQbankSetDisplayTitle,
} from "@kg/qbank/client";
import type { QbankBenchmark, QbankStructureSpec } from "@kg/qbank/types";
import { formatClockSec } from "@/lib/qbank-adapter";
import { cn } from "@/lib/cn";

function buildTimeLimitOptions(
  recommendedMinutes: number,
): Array<{ label: string; sec: number | null }> {
  if (recommendedMinutes <= 15) {
    return [
      { label: "12 分钟", sec: 720 },
      { label: `${recommendedMinutes} 分钟（推荐）`, sec: recommendedMinutes * 60 },
      { label: "20 分钟", sec: 1200 },
      { label: "不限时", sec: null },
    ];
  }
  return [
    { label: `${Math.max(10, recommendedMinutes - 5)} 分钟`, sec: Math.max(10, recommendedMinutes - 5) * 60 },
    { label: `${recommendedMinutes} 分钟（推荐）`, sec: recommendedMinutes * 60 },
    { label: `${recommendedMinutes + 5} 分钟`, sec: (recommendedMinutes + 5) * 60 },
    { label: "不限时", sec: null },
  ];
}

export function QbankMockSetup({
  bankTitle,
  setTitle,
  setNo,
  totalQuestions,
  recommendedMinutes,
  structure,
  benchmark,
  selectedLimitSec,
  onSelectLimitSec,
  onStartMock,
  onSwitchToMaterial,
  completedMocks,
  onOpenHistoryReport,
}: {
  bankTitle: string;
  setTitle: string;
  setNo?: number;
  totalQuestions: number;
  recommendedMinutes: number;
  structure?: QbankStructureSpec;
  benchmark: QbankBenchmark | null;
  selectedLimitSec: number | null;
  onSelectLimitSec: (sec: number | null) => void;
  onStartMock: () => void;
  onSwitchToMaterial: () => void;
  completedMocks: readonly QbankSessionRecord[];
  onOpenHistoryReport: (sessionId: string) => void;
}) {
  const isStandalone = structure?.kind === "standalone-sets";
  const showBenchmark = Boolean(benchmark) && structure?.hasBenchmark !== false;
  const timeLimitOptions = buildTimeLimitOptions(recommendedMinutes);

  return (
    <section className="mx-auto max-w-2xl space-y-5 py-4">
      <div className="riso-card-active space-y-4 p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-line-strong bg-riso-mint px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
            整套模考 · {totalQuestions} 题
          </span>
          {showBenchmark && benchmark ? (
            <span className="font-mono text-2xs num text-muted">
              花生均分 {benchmark.peanutAvgCorrect}/{totalQuestions}
            </span>
          ) : (
            <span className="font-mono text-2xs num text-muted">
              推荐限时 {recommendedMinutes} 分钟
            </span>
          )}
        </div>
        <h1 className="font-display text-2xl font-bold text-ink">
          {setNo !== undefined
            ? formatQbankSetDisplayTitle(bankTitle, setTitle, setNo)
            : `${bankTitle} · ${setTitle}`}
        </h1>
        <p className="text-sm leading-6 text-muted">
          {isStandalone
            ? `本套共 ${totalQuestions} 道独立真题，模考期间不展示答案、真题出处与考点分类；可直接在题面上打开手写草稿画辅助线/标点（按本次会话隔离），支持中途离开断点续做，统一交卷后生成战报。`
            : `四篇材料共 ${totalQuestions} 题，模考期间不展示答案、正确率、题型分类与材料定位标注；每次新开模考均提供空白草稿层，支持中途离开断点续做，统一交卷后生成战报并永久保留每次模考历史。`}
        </p>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-ink">选择限时：</p>
          <div className="flex flex-wrap gap-2">
            {timeLimitOptions.map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => onSelectLimitSec(opt.sec)}
                className={cn(
                  "tap-control inline-flex min-h-10 items-center rounded-full border-2 px-4 py-1.5 text-xs font-semibold transition-colors",
                  selectedLimitSec === opt.sec
                    ? "border-line-strong bg-riso-butter text-riso-ink shadow-control"
                    : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5 pt-2">
          <button
            type="button"
            onClick={onStartMock}
            className="riso-pill tap-control inline-flex min-h-11 items-center gap-2 bg-accent px-5 py-2 text-sm font-bold text-accent-ink hover:bg-accent-strong"
          >
            <Play className="size-4" aria-hidden />
            开始整套模考
          </button>
          <button
            type="button"
            onClick={onSwitchToMaterial}
            className="riso-pill tap-control inline-flex min-h-11 items-center gap-2 bg-surface px-4 py-2 text-sm font-semibold text-ink hover:bg-surface-2"
          >
            <Layers className="size-4" aria-hidden />
            {isStandalone ? "先逐题精练" : "先单篇精练"}
          </button>
        </div>
      </div>

      {completedMocks.length > 0 ? (
        <div className="riso-card space-y-3 p-4">
          <h2 className="text-sm font-bold text-ink">
            本套历史模考记录（{completedMocks.length} 次）
          </h2>
          <div className="divide-y divide-line">
            {completedMocks.map((s) => {
              const delta =
                showBenchmark && benchmark
                  ? formatPeanutDelta(s.correctCount, benchmark.peanutAvgCorrect)
                  : null;
              return (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <span className="font-mono font-bold num text-ink">
                      {s.correctCount} / {s.totalQuestions}
                    </span>
                    <span className="ml-2 font-mono text-2xs num text-muted">
                      用时 {formatClockSec(s.elapsedSec)}
                    </span>
                    {delta ? (
                      <span
                        className={cn(
                          "ml-2 rounded-full border px-2 py-0.5 font-mono text-2xs num",
                          delta.tone === "positive"
                            ? "border-positive/40 bg-positive-soft text-positive"
                            : "border-negative/40 bg-negative-soft text-negative",
                        )}
                      >
                        {delta.label}
                      </span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenHistoryReport(s.id)}
                    className="tap-control rounded-full border border-line-sheet bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-2"
                  >
                    查看战报
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </section>
  );
}
