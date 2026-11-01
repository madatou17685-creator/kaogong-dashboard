"use client";

import { ChevronDown } from "lucide-react";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";
import {
  summarizePageLearning,
  type TutorialLearningBlock,
} from "@/lib/tutorial-learning";
import { cn } from "@/lib/cn";

/**
 * 本页学习状态（M15.2）
 *
 * “本页当前已答”只数当前 answers，整页重做后会减少；
 * 与首页“教程已答”（attempts 历史）分开命名。
 */
export function PageLearningStatus({
  interactiveBlocks,
  className,
  compact = false,
  emptyLabel = "本页无互动题",
}: {
  interactiveBlocks: TutorialLearningBlock[];
  className?: string;
  compact?: boolean;
  emptyLabel?: string;
}) {
  const { ready, progress } = useTutorialProgress();
  const summary = summarizePageLearning(interactiveBlocks, progress);

  const jumpToNext = () => {
    if (!summary.nextBlockId) return;
    const target = document.getElementById(
      `tutorial-block-${summary.nextBlockId}`,
    );
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    if (!target.hasAttribute("tabindex")) {
      target.setAttribute("tabindex", "-1");
    }
    window.requestAnimationFrame(() => target.focus({ preventScroll: true }));
  };

  if (!ready) {
    return (
      <p className={cn("text-[11px] text-subtle", className)}>
        正在读取本页进度…
      </p>
    );
  }

  if (summary.total === 0) {
    return (
      <p className={cn("text-[11px] text-subtle", className)}>{emptyLabel}</p>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted",
        className,
      )}
    >
      <span className="tabular-nums">
        本页当前已答 {summary.answered}/{summary.total}
      </span>
      <span aria-hidden className="text-subtle">
        ·
      </span>
      <span className="tabular-nums">待答 {summary.pending}</span>
      <span aria-hidden className="text-subtle">
        ·
      </span>
      <span className={cn("tabular-nums", summary.wrong > 0 ? "text-negative" : "")}>
        最近答错 {summary.wrong}
      </span>
      {summary.nextBlockId ? (
        <button
          type="button"
          onClick={jumpToNext}
          className={cn(
            "inline-flex items-center gap-0.5 rounded-[4px] border border-line px-1.5 py-0.5 text-[10px] text-muted hover:bg-surface-2 hover:text-ink",
            compact ? "" : "ml-1",
          )}
        >
          <ChevronDown className="size-3" aria-hidden />
          下一未答
        </button>
      ) : (
        <span className="text-positive">本页已完成当前作答</span>
      )}
    </div>
  );
}
