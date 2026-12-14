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
      className="riso-card-active p-4 text-today-ink"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="size-5 text-positive" aria-hidden />
          <div>
            <p className="text-sm font-bold text-today-ink">
              本组 {total} 题已完成 · 命中 {correct}/{total}（
              {Math.round((correct / total) * 100)}%）
            </p>
            <p className="text-2xs text-today-muted">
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
              className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-coral px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-butter focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              回炉重刷错题 ({wrongCount})
            </button>
          ) : null}
          <button
            type="button"
            onClick={onStartNext}
            className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-butter px-3.5 py-1.5 text-xs font-bold text-riso-ink hover:bg-riso-mint focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            再来一组新题 →
          </button>
        </div>
      </div>
    </section>
  );
}
