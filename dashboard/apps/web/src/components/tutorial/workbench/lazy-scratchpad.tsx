"use client";

import dynamic from "next/dynamic";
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
      <div
        aria-live="polite"
        className="pointer-events-none absolute inset-0 z-10 flex items-end justify-center p-3"
      >
        <span className="rounded-control border border-line bg-canvas/95 px-2.5 py-1 text-xs text-subtle">
          正在初始化手写草稿...
        </span>
      </div>
    ),
  },
);

function hasStrokes(strokesJson: string | undefined): boolean {
  return Boolean(strokesJson && strokesJson !== "[]");
}

/**
 * 题目卡片右上角「手写草稿」开关按钮（位于用时旁、收藏星标前）。
 */
export function LazyQuestionScratchpadButton({
  questionId,
  editing,
  onToggle,
}: {
  questionId: string;
  editing: boolean;
  onToggle: () => void;
}) {
  const session = useOptionalLearningSession();
  if (!session) return null;

  const hasSavedStrokes = hasStrokes(
    session.snapshot.annotations[questionId]?.strokesJson,
  );

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={editing}
      title={editing ? "退出手写草稿（Esc）" : "在题目上直接手写草稿与标记"}
      className={cn(
        "tap-control relative z-20 inline-flex items-center gap-1.5 rounded-control border px-2 py-1 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        editing
          ? "border-accent bg-accent-soft text-accent"
          : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
      )}
    >
      {editing ? (
        <>
          <X className="size-3.5" aria-hidden />
          退出草稿
        </>
      ) : (
        <>
          <PenTool className="size-3.5" aria-hidden />
          {hasSavedStrokes ? "编辑草稿" : "手写草稿"}
          {hasSavedStrokes ? (
            <span aria-hidden className="size-1.5 rounded-full bg-accent" />
          ) : null}
        </>
      )}
    </button>
  );
}

/**
 * 按需懒加载整卡透明手写叠加层（Tutorial 2.0 性能优化）：
 * - 无已存笔迹且未进入编辑态时完全不挂载 <AnnotationCanvas>、<canvas> 与 ResizeObserver；
 * - 开启编辑或已有笔迹时直接覆盖在整张题目卡片上书写与展示，笔画自动写入 data/learning.db。
 */
export function LazyQuestionScratchpad({
  questionId,
  editing,
  onExit,
}: {
  questionId: string;
  editing: boolean;
  onExit: () => void;
}) {
  const session = useOptionalLearningSession();
  if (!session) return null;

  const hasSavedStrokes = hasStrokes(
    session.snapshot.annotations[questionId]?.strokesJson,
  );
  const open = editing || hasSavedStrokes;

  return open ? (
    <DynamicAnnotationCanvas
      blockId={questionId}
      editing={editing}
      onExit={onExit}
      showRuledLines={false}
    />
  ) : null;
}
