"use client";

import { useMemo } from "react";
import { Crosshair, Scissors, X } from "lucide-react";
import { analyzeCompressionOpportunities } from "@/lib/shenlun-compression-coach";
import { cn } from "@/lib/cn";

export function CompressionCoachPanel({
  answerText,
  materialCorpus,
  wordLimitMax,
  customWaterWords,
  onLocateRange,
  onApplyReplacement,
  onClose,
}: {
  answerText: string;
  materialCorpus?: string | null;
  wordLimitMax: number | null;
  customWaterWords?: readonly string[];
  onLocateRange: (start: number, end: number, label: string) => void;
  onApplyReplacement: (start: number, end: number, replacement: string) => void;
  onClose: () => void;
}) {
  const report = useMemo(
    () =>
      analyzeCompressionOpportunities({
        answerText,
        materialCorpus,
        wordLimitMax,
        customWaterWords,
      }),
    [answerText, customWaterWords, materialCorpus, wordLimitMax],
  );

  return (
    <section
      data-shenlun-compression-coach
      aria-label="四刀压字教练"
      className="riso-sheet space-y-2.5 border-2 border-line-strong bg-surface p-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <Scissors className="size-3.5 text-mark" aria-hidden />
          <span className="font-display font-bold text-ink">
            四刀压字教练
          </span>
          <span className="num rounded-full border border-positive/35 bg-positive/12 px-2 py-0.5 text-2xs font-bold text-positive">
            预计可省 {report.totalEstimatedSavedCells} 格
          </span>
          {report.canReturnWithinRedLine && wordLimitMax ? (
            <span className="rounded-full bg-riso-mint px-2 py-0.5 text-2xs font-bold text-riso-ink">
              压完预计可回 {wordLimitMax} 格红线内
            </span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="收起四刀压字教练"
          className="riso-tool tap-expand inline-flex size-7 items-center justify-center text-muted hover:text-ink"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </div>

      {report.items.length === 0 ? (
        <p className="py-2 text-2xs text-positive">
          未检出明显水词、口语长句或大段原文照抄，语言密度良好！
        </p>
      ) : (
        <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
          {report.items.map((item) => (
            <div
              key={item.id}
              data-compression-item={item.kind}
              className="space-y-1 rounded-control border border-line bg-surface-2/60 p-2 text-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 font-semibold",
                      item.kind === "water"
                        ? "bg-warning/15 text-warning"
                        : item.kind === "lexicon"
                          ? "bg-mark/12 text-mark"
                          : "bg-negative/12 text-negative",
                    )}
                  >
                    {item.badge}
                  </span>
                  <span className="font-bold text-ink">{item.title}</span>
                </div>
                <span className="num font-mono text-positive">
                  可省 {item.estimatedSavedCells} 格
                </span>
              </div>

              <p className="line-clamp-2 text-muted">
                原句：「{item.originalSnippet}」
              </p>
              {item.replacement !== null ? (
                <p className="text-ink">
                  建议：
                  {item.replacement === "" ? (
                    <span className="font-semibold text-negative">直接删除</span>
                  ) : (
                    <strong className="font-semibold text-mark">
                      {item.replacement}
                    </strong>
                  )}
                </p>
              ) : null}
              <p className="text-[11px] text-subtle">{item.reason}</p>

              <div className="flex flex-wrap items-center justify-end gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() =>
                    onLocateRange(item.start, item.end, item.title)
                  }
                  className="riso-tool tap-compact inline-flex items-center gap-1 px-2 py-0.5 text-2xs font-medium text-ink hover:bg-surface"
                >
                  <Crosshair className="size-3" aria-hidden />
                  定位
                </button>
                {item.replacement !== null ? (
                  <button
                    type="button"
                    data-compression-apply={item.kind}
                    onClick={() =>
                      onApplyReplacement(item.start, item.end, item.replacement!)
                    }
                    className="riso-pill tap-compact inline-flex items-center gap-1 bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
                  >
                    {item.replacement === "" ? "一键删水" : "一键替换"}
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
