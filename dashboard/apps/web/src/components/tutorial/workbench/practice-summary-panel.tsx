"use client";

import { CheckCircle2, RotateCcw } from "lucide-react";
import type { PracticeMode } from "@/lib/practice-engine";

export function PracticeSummaryPanel({
  total,
  correct,
  wrongCount,
  mode,
  onRetryWrong,
  onStartNext,
}: {
  total: number;
  correct: number;
  wrongCount: number;
  mode: PracticeMode;
  onRetryWrong: () => void;
  onStartNext: () => void;
}) {
  return (
    <section
      data-practice-summary
      className="rounded-card border border-positive/40 bg-positive-soft/40 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="size-5 text-positive" aria-hidden />
          <div>
            <p className="text-sm font-medium text-ink">
              本组 {total} 题已完成 · 命中 {correct}/{total}（
              {Math.round((correct / total) * 100)}%）
            </p>
            <p className="text-2xs text-muted">
              {mode === "recognize"
                ? "识别训练记录已保存；点错模型建议回原课重读「30 秒识别卡」。"
                : "作答与 3/7/14 天复习排期已实时写入 learning.db。"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {wrongCount > 0 ? (
            <button
              type="button"
              onClick={onRetryWrong}
              className="tap-control inline-flex items-center gap-1 rounded-control border border-negative/40 bg-surface px-3 py-1.5 text-xs font-medium text-negative hover:bg-negative-soft"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              回炉重刷错题 ({wrongCount})
            </button>
          ) : null}
          <button
            type="button"
            onClick={onStartNext}
            className="tap-control inline-flex items-center gap-1 rounded-control bg-accent px-3 py-1.5 text-xs font-medium text-accent-ink hover:bg-accent-strong"
          >
            再来一组新题 →
          </button>
        </div>
      </div>
    </section>
  );
}
