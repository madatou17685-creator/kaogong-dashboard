"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { TutorialAnnotation, TutorialStroke } from "@/lib/annotation/ink";
import {
  clearAnswerInProgress,
  clearAnswersInProgress,
  clearErrorTagsInProgress,
  emptyProgress,
  markPageReadInProgress,
  parseProgress,
  recordPageVisit,
  setAnswerInProgress,
  setDraftInProgress,
  setErrorTagsInProgress,
  type TutorialAnswerInput,
  type TutorialDraft,
  type TutorialErrorTag,
  type TutorialProgress,
} from "@/lib/tutorial-learning";

export type { TutorialAnnotation, TutorialStroke };
export type {
  TutorialAnswer,
  TutorialAttempt,
  TutorialDraft,
  TutorialErrorTag,
  TutorialProgress,
} from "@/lib/tutorial-learning";

/**
 * 教程进度（T9.8 / T10.1 / M15.1 / M34.1）
 *
 * localStorage key: kg:tutorial:v1:{tutorialKey}
 * 资料分析仍是 kg:tutorial:v1:ziliaofenxi，旧进度可读。
 * 内部 schema v3：answers 是当前状态，attempts 是历史（首条 + 最近 19 条），
 * errorTags 是错因；重做不清历史/错因。
 * 只存个人学习状态，不写数据库、不上传。
 */

export function tutorialProgressKey(tutorialKey: string): string {
  return `kg:tutorial:v1:${tutorialKey}`;
}

/** 兼容旧代码；资料分析 key 与历史值完全一致 */
export const TUTORIAL_PROGRESS_KEY = tutorialProgressKey("ziliaofenxi");

export function readStoredProgress(
  tutorialKey = "ziliaofenxi",
): TutorialProgress {
  if (typeof window === "undefined") return emptyProgress();
  try {
    return parseProgress(
      window.localStorage.getItem(tutorialProgressKey(tutorialKey)),
    );
  } catch {
    return emptyProgress();
  }
}

interface TutorialProgressValue {
  ready: boolean;
  progress: TutorialProgress;
  setLastPage: (pageId: string) => void;
  markPageRead: (pageId: string, percent?: number) => void;
  setAnswer: (blockId: string, answer: TutorialAnswerInput) => void;
  setDraft: (
    blockId: string,
    draft: Pick<TutorialDraft, "choice" | "excludedKeys"> & {
      payload?: string;
    },
  ) => void;
  clearAnswer: (blockId: string) => void;
  clearAnswers: (blockIds: string[]) => void;
  toggleBookmark: (pageId: string) => void;
  toggleFavorite: (blockId: string) => void;
  setNote: (blockId: string, text: string) => void;
  /** 写入/覆盖错因；空数组等同清空 */
  setErrorTags: (blockId: string, tags: readonly TutorialErrorTag[]) => void;
  clearErrorTags: (blockId: string) => void;
  setAnnotation: (
    blockId: string,
    strokes: TutorialStroke[],
    aspect?: number,
  ) => void;
  exportProgress: () => string;
}

export const TutorialProgressContext =
  createContext<TutorialProgressValue | null>(null);

export function TutorialProgressProvider({
  tutorialKey,
  children,
}: {
  tutorialKey: string;
  children: ReactNode;
}) {
  const [progress, setProgress] = useState<TutorialProgress>(emptyProgress);
  const [ready, setReady] = useState(false);
  const storageKey = tutorialProgressKey(tutorialKey);

  useEffect(() => {
    setReady(false);
    setProgress(readStoredProgress(tutorialKey));
    setReady(true);
  }, [tutorialKey]);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(progress));
    } catch {
      // localStorage 不可用/超限时保持内存态，不阻断阅读
    }
  }, [progress, ready, storageKey]);

  const setLastPage = useCallback((pageId: string) => {
    setProgress((prev) => recordPageVisit(prev, pageId));
  }, []);

  const markPageRead = useCallback((pageId: string, percent = 100) => {
    setProgress((prev) => markPageReadInProgress(prev, pageId, percent));
  }, []);

  const setAnswer = useCallback(
    (blockId: string, answer: TutorialAnswerInput) => {
      setProgress((prev) => setAnswerInProgress(prev, blockId, answer));
    },
    [],
  );

  const setDraft = useCallback(
    (
      blockId: string,
      draft: Pick<TutorialDraft, "choice" | "excludedKeys"> & {
        payload?: string;
      },
    ) => {
      setProgress((prev) => setDraftInProgress(prev, blockId, draft));
    },
    [],
  );

  const clearAnswer = useCallback((blockId: string) => {
    setProgress((prev) => clearAnswerInProgress(prev, blockId));
  }, []);

  const clearAnswers = useCallback((blockIds: string[]) => {
    setProgress((prev) => clearAnswersInProgress(prev, blockIds));
  }, []);

  const toggleBookmark = useCallback((pageId: string) => {
    setProgress((prev) => ({
      ...prev,
      bookmarks: prev.bookmarks.includes(pageId)
        ? prev.bookmarks.filter((id) => id !== pageId)
        : [...prev.bookmarks, pageId],
    }));
  }, []);

  const toggleFavorite = useCallback((blockId: string) => {
    setProgress((prev) => ({
      ...prev,
      favorites: prev.favorites.includes(blockId)
        ? prev.favorites.filter((id) => id !== blockId)
        : [...prev.favorites, blockId],
    }));
  }, []);

  const setNote = useCallback((blockId: string, text: string) => {
    setProgress((prev) => {
      const notes = { ...prev.notes };
      if (text.trim().length === 0) {
        delete notes[blockId];
      } else {
        notes[blockId] = { text, updatedAt: Date.now() };
      }
      return { ...prev, notes };
    });
  }, []);

  const setErrorTags = useCallback(
    (blockId: string, tags: readonly TutorialErrorTag[]) => {
      setProgress((prev) => setErrorTagsInProgress(prev, blockId, tags));
    },
    [],
  );

  const clearErrorTags = useCallback((blockId: string) => {
    setProgress((prev) => clearErrorTagsInProgress(prev, blockId));
  }, []);

  const setAnnotation = useCallback(
    (blockId: string, strokes: TutorialStroke[], aspect?: number) => {
      setProgress((prev) => {
        const annotations = { ...prev.annotations };
        if (strokes.length === 0) {
          delete annotations[blockId];
        } else {
          const annotation: TutorialAnnotation = {
            strokes,
            updatedAt: Date.now(),
          };
          if (aspect !== undefined && Number.isFinite(aspect) && aspect > 0) {
            annotation.aspect = aspect;
          }
          annotations[blockId] = annotation;
        }
        return { ...prev, annotations };
      });
    },
    [],
  );

  const exportProgress = useCallback(
    () => JSON.stringify(progress, null, 2),
    [progress],
  );

  const value = useMemo<TutorialProgressValue>(
    () => ({
      ready,
      progress,
      setLastPage,
      markPageRead,
      setAnswer,
      setDraft,
      clearAnswer,
      clearAnswers,
      toggleBookmark,
      toggleFavorite,
      setNote,
      setErrorTags,
      clearErrorTags,
      setAnnotation,
      exportProgress,
    }),
    [
      ready,
      progress,
      setLastPage,
      markPageRead,
      setAnswer,
      setDraft,
      clearAnswer,
      clearAnswers,
      toggleBookmark,
      toggleFavorite,
      setNote,
      setErrorTags,
      clearErrorTags,
      setAnnotation,
      exportProgress,
    ],
  );

  return (
    <TutorialProgressContext.Provider value={value}>
      {children}
    </TutorialProgressContext.Provider>
  );
}

export function useOptionalTutorialProgress(): TutorialProgressValue | null {
  return useContext(TutorialProgressContext);
}

export function useTutorialProgress(): TutorialProgressValue {
  const context = useContext(TutorialProgressContext);
  if (!context) {
    throw new Error("useTutorialProgress 必须在 TutorialProgressProvider 内使用");
  }
  return context;
}
