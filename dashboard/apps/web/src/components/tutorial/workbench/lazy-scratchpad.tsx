"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { PenTool, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useOptionalLearningSession } from "@/components/tutorial/workbench/use-learning-session";

const DynamicAnnotationCanvas = dynamic(
  () =>
    import("@/components/tutorial/annotation-canvas").then(
      (mod) => mod.AnnotationCanvas,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-48 items-center justify-center rounded-card border border-line bg-surface-2/40 text-xs text-subtle">
        正在初始化手写草稿板...
      </div>
    ),
  },
);

/**
 * 按需懒加载手写批注/草稿板（Tutorial 2.0 性能优化）：
 * - 默认完全不挂载 <AnnotationCanvas>、<canvas> 与 ResizeObserver；
 * - 只有用户主动点开「草稿 / 批注」时才加载画布，笔画自动写入 data/learning.db。
 */
export function LazyQuestionScratchpad({
  questionId,
}: {
  questionId: string;
}) {
  const session = useOptionalLearningSession();
  const [open, setOpen] = useState(false);

  if (!session) return null;

  const savedAnnotation = session.snapshot.annotations[questionId];
  const hasSavedStrokes = Boolean(
    savedAnnotation &&
      savedAnnotation.strokesJson &&
      savedAnnotation.strokesJson !== "[]",
  );

  return (
    <div data-lazy-scratchpad={questionId} className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className={cn(
            "tap-control inline-flex items-center gap-1.5 rounded-control border px-2.5 py-1 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            open
              ? "border-accent bg-accent-soft text-accent"
              : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
          )}
        >
          {open ? (
            <>
              <X className="size-3.5" aria-hidden />
              收起草稿板
            </>
          ) : (
            <>
              <PenTool className="size-3.5" aria-hidden />
              {hasSavedStrokes ? "展开草稿笔迹" : "打开手写草稿"}
              {hasSavedStrokes ? (
                <span
                  aria-hidden
                  className="size-1.5 rounded-full bg-accent"
                />
              ) : null}
            </>
          )}
        </button>
      </div>

      {open ? (
        <div className="relative min-h-[260px] overflow-hidden rounded-card border border-line bg-surface-2/30">
          <DynamicAnnotationCanvas
            blockId={questionId}
            editing={open}
            onExit={() => setOpen(false)}
          />
        </div>
      ) : null}
    </div>
  );
}
