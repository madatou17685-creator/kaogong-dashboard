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
        <span className="rounded-control border border-line bg-canvas px-2.5 py-1 text-xs text-subtle">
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
const standaloneFetchedAt = new Map<string, number>();
const standaloneInflight = new Map<string, Promise<void>>();
const standaloneListeners = new Set<() => void>();
const STANDALONE_CACHE_TTL_MS = 10_000;

function notifyStandaloneListeners(): void {
  for (const listener of standaloneListeners) {
    listener();
  }
}

async function fetchStandaloneCourseSnapshot(courseKey: string): Promise<void> {
  const existing = standaloneInflight.get(courseKey);
  if (existing) return existing;
  const req = fetch(
    `/api/learning?mode=snapshot&courseKey=${encodeURIComponent(courseKey)}`,
    { cache: "no-store" },
  )
    .then((res) => (res.ok ? res.json() : null))
    .then((data: { snapshot?: CourseLearningSnapshot } | null) => {
      if (!data?.snapshot) return;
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
      standaloneFetchedAt.set(courseKey, Date.now());
      notifyStandaloneListeners();
    })
    .catch(() => {
      // 读取失败时保留现有缓存，不阻断做题
    })
    .finally(() => {
      standaloneInflight.delete(courseKey);
    });
  standaloneInflight.set(courseKey, req);
  return req;
}

function useStandaloneCourseAnnotation(
  enabled: boolean,
  courseKey: string | undefined,
  questionId: string,
) {
  const [, setTick] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastPayload, setLastPayload] = useState<{
    strokes: TutorialStroke[];
    aspect?: number;
  } | null>(null);

  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    standaloneListeners.add(bump);
    return () => {
      standaloneListeners.delete(bump);
    };
  }, []);

  useEffect(() => {
    if (!enabled || !courseKey) return;
    const fetchedAt = standaloneFetchedAt.get(courseKey) ?? 0;
    if (
      !standaloneCache.has(courseKey) ||
      Date.now() - fetchedAt > STANDALONE_CACHE_TTL_MS
    ) {
      void fetchStandaloneCourseSnapshot(courseKey);
    }
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void fetchStandaloneCourseSnapshot(courseKey);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [courseKey, enabled]);

  const record = courseKey ? standaloneCache.get(courseKey)?.[questionId] : undefined;

  const persist = useCallback(
    (strokes: TutorialStroke[], aspect?: number) => {
      if (!courseKey) return;
      const strokesJson = JSON.stringify(strokes);
      const updatedAt = Date.now();
      setSaveError(null);
      setLastPayload({ strokes, aspect });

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
      })
        .then(async (res) => {
          if (!res.ok) {
            const err = (await res.json().catch(() => null)) as {
              error?: string;
            } | null;
            throw new Error(err?.error ?? `HTTP ${res.status}`);
          }
          standaloneFetchedAt.set(courseKey, Date.now());
        })
        .catch((err) => {
          setSaveError(
            `草稿保存失败（${err instanceof Error ? err.message : "网络错误"}）`,
          );
        });
    },
    [courseKey, questionId],
  );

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
      persist(strokes, aspect);
    },
    [courseKey, persist, questionId],
  );

  const retrySave = useCallback(() => {
    if (lastPayload) {
      persist(lastPayload.strokes, lastPayload.aspect);
    }
  }, [lastPayload, persist]);

  return { record, onSave, saveError, retrySave };
}

export interface CustomScratchpadStorage {
  strokesJson?: string;
  aspect?: number | null;
  updatedAt?: number;
  onSave: (strokesJson: string, aspect: number | null) => void;
}

/**
 * 题目卡片右上角「手写草稿」开关按钮（位于用时旁、收藏星标前）。
 */
export function LazyQuestionScratchpadButton({
  questionId,
  courseKey,
  editing,
  onToggle,
  customStorage,
}: {
  questionId: string;
  courseKey?: string;
  editing: boolean;
  onToggle: () => void;
  /** 可选自定义存储（如 /qbank 统一经 /api/qbank 写入并按模考会话隔离） */
  customStorage?: CustomScratchpadStorage;
}) {
  const session = useOptionalLearningSession();
  const standalone = useStandaloneCourseAnnotation(
    !customStorage && !session && Boolean(courseKey),
    courseKey,
    questionId,
  );

  if (!customStorage && !session && !courseKey) return null;

  const hasSavedStrokes = customStorage
    ? hasStrokes(customStorage.strokesJson)
    : session
      ? hasStrokes(session.snapshot.annotations[questionId]?.strokesJson)
      : hasStrokes(standalone.record?.strokesJson);

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={editing}
      title={
        editing
          ? "退出手写草稿（Esc / P）"
          : "在题目上直接手写草稿与标记（快捷键 P）"
      }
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
  customStorage,
}: {
  questionId: string;
  courseKey?: string;
  editing: boolean;
  onExit: () => void;
  /** 可选自定义存储（如 /qbank 统一经 /api/qbank 写入并按模考会话隔离） */
  customStorage?: CustomScratchpadStorage;
}) {
  const session = useOptionalLearningSession();
  const standalone = useStandaloneCourseAnnotation(
    !customStorage && !session && Boolean(courseKey),
    courseKey,
    questionId,
  );

  const sessionRecord = session?.snapshot.annotations[questionId];
  const activeRecord = customStorage
    ? {
        strokesJson: customStorage.strokesJson,
        aspect: customStorage.aspect ?? null,
        updatedAt: customStorage.updatedAt,
      }
    : session
      ? sessionRecord
      : standalone.record;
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
      if (customStorage) {
        customStorage.onSave(JSON.stringify(strokes), aspect ?? null);
        return;
      }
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
    [customStorage, questionId, session, standalone],
  );

  const externalStorage = useMemo(
    () => ({
      annotation: parsedAnnotation,
      onSave: handleSave,
    }),
    [handleSave, parsedAnnotation],
  );

  if (!customStorage && !session && !courseKey) return null;

  const open = editing || hasStrokes(activeRecord?.strokesJson);

  return open ? (
    <>
      <DynamicAnnotationCanvas
        blockId={questionId}
        editing={editing}
        onExit={onExit}
        showRuledLines={false}
        externalStorage={externalStorage}
      />
      {!session && standalone.saveError ? (
        <div
          role="alert"
          className="pointer-events-auto absolute bottom-2 right-2 z-30 flex items-center gap-2 rounded-control border border-negative/40 bg-canvas px-2.5 py-1 text-2xs text-negative"
        >
          <span>{standalone.saveError}</span>
          <button
            type="button"
            onClick={standalone.retrySave}
            className="underline hover:opacity-80"
          >
            重试
          </button>
        </div>
      ) : null}
    </>
  ) : null;
}
