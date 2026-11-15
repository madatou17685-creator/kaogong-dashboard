"use client";

import { useEffect, useState } from "react";
import { scrollIntoViewSafe } from "@/lib/motion";
import { ChevronDown } from "lucide-react";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";
import {
  formatDurationMs,
  summarizePageLearning,
  type TutorialLearningBlock,
} from "@/lib/tutorial-learning";
import {
  emptyShenlunGuidedStore,
  getShenlunGuidedGuideState,
  parseShenlunGuidedStore,
  SHENLUN_GUIDED_STORAGE_KEY,
  summarizeShenlunGuidedPageProgress,
  type ShenlunGuidedStore,
} from "@/lib/shenlun-guided-learning";
import type { ShenlunGuideStepKind } from "@kg/tutorial/shenlun-fangfa/guided-practice";
import { cn } from "@/lib/cn";

export interface PageGuidedStatusInput {
  guideId: string;
  guideVersion: string;
  steps: ReadonlyArray<{ stepId: string; kind: ShenlunGuideStepKind }>;
}

interface GuidedStepProgress {
  completed: number;
  total: number;
  inProgress: boolean;
  done: boolean;
}

/**
 * 本页学习状态（M15.2 / M24.3）
 *
 * “本页当前已答”只数当前 answers，整页重做后会减少；
 * 与首页“教程已答”（attempts 历史）分开命名。
 * 方法论页额外读 `kg:shenlun-method-guide:v1`，显示本页带做步数，
 * 避免 slm-04 / slm-13 这类“只有带做没有自测”的页面被误判为无互动。
 */
export function PageLearningStatus({
  interactiveBlocks,
  className,
  compact = false,
  emptyLabel = "本页无互动题",
  guided = null,
}: {
  interactiveBlocks: TutorialLearningBlock[];
  className?: string;
  compact?: boolean;
  emptyLabel?: string;
  guided?: PageGuidedStatusInput | null;
}) {
  const { ready, progress } = useTutorialProgress();
  const summary = summarizePageLearning(interactiveBlocks, progress);
  const [guidedStore, setGuidedStore] = useState<ShenlunGuidedStore | null>(
    null,
  );

  useEffect(() => {
    if (!guided) return;
    const read = (): void => {
      try {
        setGuidedStore(
          parseShenlunGuidedStore(
            window.localStorage.getItem(SHENLUN_GUIDED_STORAGE_KEY),
          ),
        );
      } catch {
        setGuidedStore(emptyShenlunGuidedStore());
      }
    };
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null || event.key === SHENLUN_GUIDED_STORAGE_KEY) {
        read();
      }
    };
    read();
    window.addEventListener("focus", read);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("focus", read);
      window.removeEventListener("storage", onStorage);
    };
  }, [guided?.guideId, guided?.guideVersion]);

  const guidedProgress: GuidedStepProgress | null = guided
    ? summarizeShenlunGuidedPageProgress(
        guided.steps,
        getShenlunGuidedGuideState(
          guidedStore ?? emptyShenlunGuidedStore(),
          guided,
        ).state,
      )
    : null;

  const jumpToNext = () => {
    if (!summary.nextBlockId) return;
    const target = document.getElementById(
      `tutorial-block-${summary.nextBlockId}`,
    );
    if (!target) return;
    scrollIntoViewSafe(target, { block: "start" });
    if (!target.hasAttribute("tabindex")) {
      target.setAttribute("tabindex", "-1");
    }
    window.requestAnimationFrame(() => target.focus({ preventScroll: true }));
  };

  if (!ready) {
    return (
      <p className={cn("text-xs text-subtle", className)}>
        正在读取本页进度…
      </p>
    );
  }

  if (summary.total === 0 && !guided) {
    return (
      <p className={cn("text-xs text-subtle", className)}>{emptyLabel}</p>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted",
        className,
      )}
    >
      {summary.total > 0 ? (
        <>
          <span className="num">
            本页当前已答 {summary.answered}/{summary.total}
          </span>
          <span aria-hidden className="text-subtle">
            ·
          </span>
          <span className="num">待答 {summary.pending}</span>
          <span aria-hidden className="text-subtle">
            ·
          </span>
          <span
            className={cn(
              "num",
              summary.wrong > 0 ? "text-negative" : "",
            )}
          >
            最近答错 {summary.wrong}
          </span>
          {summary.totalDurationMs > 0 ? (
            <>
              <span aria-hidden className="text-subtle">
                ·
              </span>
              <span className="num" data-page-duration>
                本页用时 {formatDurationMs(summary.totalDurationMs)}
              </span>
            </>
          ) : null}
        </>
      ) : null}

      {guidedProgress ? (
        <>
          {summary.total > 0 ? (
            <span aria-hidden className="text-subtle">
              ·
            </span>
          ) : null}
          <span
            data-shenlun-page-guided-status
            className={cn(
              "num",
              guidedProgress.done ? "text-positive" : "",
            )}
          >
            {guidedStore === null
              ? "带做 读取中…"
              : guidedProgress.done
                ? `带做已完成 ${guidedProgress.completed}/${guidedProgress.total} 步`
                : `带做 ${guidedProgress.completed}/${guidedProgress.total} 步${
                    guidedProgress.inProgress ? " · 进行中" : ""
                  }`}
          </span>
        </>
      ) : null}

      {summary.total === 0 && guidedProgress && !guidedProgress.done ? (
        <span className="text-subtle">本页无自测</span>
      ) : null}

      {summary.nextBlockId ? (
        <button
          type="button"
          onClick={jumpToNext}
          className={cn(
            "inline-flex items-center gap-0.5 rounded-md border border-line px-1.5 py-0.5 text-2xs text-muted hover:bg-surface-2 hover:text-ink",
            compact ? "" : "ml-1",
          )}
        >
          <ChevronDown className="size-3" aria-hidden />
          下一未答
        </button>
      ) : summary.total > 0 ? (
        <span className="text-positive">本页已完成当前作答</span>
      ) : null}
    </div>
  );
}
