"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PenTool, X } from "lucide-react";
import type { CourseLearningSnapshot } from "@kg/db";
import type { TutorialStroke } from "@/lib/annotation/ink";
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

interface ParsedAnnotation {
  strokes: TutorialStroke[];
  aspect?: number;
  updatedAt?: number;
}

function hasStrokes(strokesJson: string | undefined): boolean {
  return Boolean(strokesJson && strokesJson !== "[]" && strokesJson.trim() !== "");
}

function parseStrokesJson(
  strokesJson: string | undefined,
  aspect?: number | null,
  updatedAt?: number,
): ParsedAnnotation | undefined {
  if (!hasStrokes(strokesJson)) return undefined;
  try {
    const parsed: unknown = JSON.parse(strokesJson!);
    if (!Array.isArray(parsed)) return undefined;
    return {
      strokes: parsed as TutorialStroke[],
      aspect: aspect ?? undefined,
      updatedAt,
    };
  } catch {
    return undefined;
  }
}

const standaloneCache = new Map<
  string,
  Record<string, { strokesJson: string; aspect: number | null; updatedAt: number }>
>();
const standaloneListeners = new Set<() => void>();

function notifyStandaloneListeners(): void {
  for (const listener of standaloneListeners) {
    listener();
  }
}

function useStandaloneCourseAnnotation(
  enabled: boolean,
  courseKey: string | undefined,
  questionId: string,
) {
  const [, setTick] = useState(0);

  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    standaloneListeners.add(bump);
    return () => {
      standaloneListeners.delete(bump);
    };
  }, []);

  useEffect(() => {
    if (!enabled || !courseKey) return;
    if (standaloneCache.has(courseKey)) return;
    let cancelled = false;
    void fetch(`/api/learning?mode=snapshot&courseKey=${encodeURIComponent(courseKey)}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { snapshot?: CourseLearningSnapshot } | null) => {
        if (cancelled || !data?.snapshot) return;
        const map: Record<
          string,
          { strokesJson: string; aspect: number | null; updatedAt: number }
        > = {};
        for (const [targetId, rec] of Object.entries(data.snapshot.annotations)) {
          map[targetId] = {
            strokesJson: rec.strokesJson,
            aspect: rec.aspect,
            updatedAt: rec.updatedAt,
          };
        }
        standaloneCache.set(courseKey, map);
        notifyStandaloneListeners();
      })
      .catch(() => {
        // 离线或读取失败时保持空草稿，不影响正常做题
      });
    return () => {
      cancelled = true;
    };
  }, [courseKey, enabled]);

  const record = courseKey ? standaloneCache.get(courseKey)?.[questionId] : undefined;

  const onSave = useCallback(
    (strokes: TutorialStroke[], aspect?: number) => {
      if (!courseKey) return;
      const strokesJson = JSON.stringify(strokes);
      const updatedAt = Date.now();
      const map = { ...(standaloneCache.get(courseKey) ?? {}) };
      if (strokes.length === 0) {
        delete map[questionId];
      } else {
        map[questionId] = {
          strokesJson,
          aspect: aspect ?? null,
          updatedAt,
        };
      }
      standaloneCache.set(courseKey, map);
      notifyStandaloneListeners();

      void fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "annotation",
          courseKey,
          targetId: questionId,
          strokesJson,
          aspect: aspect ?? null,
          at: updatedAt,
        }),
      }).catch(() => {
        // 后台同步失败不阻断书写体验
      });
    },
    [courseKey, questionId],
  );

  return { record, onSave };
}

/**
 * 题目卡片右上角「手写草稿」开关按钮（位于用时旁、收藏星标前）。
 */
export function LazyQuestionScratchpadButton({
  questionId,
  courseKey,
  editing,
  onToggle,
}: {
  questionId: string;
  courseKey?: string;
  editing: boolean;
  onToggle: () => void;
}) {
  const session = useOptionalLearningSession();
  const standalone = useStandaloneCourseAnnotation(
    !session && Boolean(courseKey),
    courseKey,
    questionId,
  );

  if (!session && !courseKey) return null;

  const hasSavedStrokes = session
    ? hasStrokes(session.snapshot.annotations[questionId]?.strokesJson)
    : hasStrokes(standalone.record?.strokesJson);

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
 * - 兼容 LearningSessionProvider（单课模式）与独立 API（PracticeHub 跨课模式）；
 * - 无已存笔迹且未进入编辑态时完全不挂载 <AnnotationCanvas>。
 */
export function LazyQuestionScratchpad({
  questionId,
  courseKey,
  editing,
  onExit,
}: {
  questionId: string;
  courseKey?: string;
  editing: boolean;
  onExit: () => void;
}) {
  const session = useOptionalLearningSession();
  const standalone = useStandaloneCourseAnnotation(
    !session && Boolean(courseKey),
    courseKey,
    questionId,
  );

  const sessionRecord = session?.snapshot.annotations[questionId];
  const activeRecord = session ? sessionRecord : standalone.record;
  const parsedAnnotation = useMemo(
    () =>
      parseStrokesJson(
        activeRecord?.strokesJson,
        activeRecord?.aspect,
        activeRecord?.updatedAt,
      ),
    [activeRecord?.strokesJson, activeRecord?.aspect, activeRecord?.updatedAt],
  );

  const handleSave = useCallback(
    (strokes: TutorialStroke[], aspect?: number) => {
      if (session) {
        session.saveAnnotation(
          questionId,
          JSON.stringify(strokes),
          aspect ?? null,
        );
        return;
      }
      standalone.onSave(strokes, aspect);
    },
    [questionId, session, standalone],
  );

  const externalStorage = useMemo(
    () => ({
      annotation: parsedAnnotation,
      onSave: handleSave,
    }),
    [handleSave, parsedAnnotation],
  );

  if (!session && !courseKey) return null;

  const open = editing || hasStrokes(activeRecord?.strokesJson);

  return open ? (
    <DynamicAnnotationCanvas
      blockId={questionId}
      editing={editing}
      onExit={onExit}
      showRuledLines={false}
      externalStorage={externalStorage}
    />
  ) : null;
}
