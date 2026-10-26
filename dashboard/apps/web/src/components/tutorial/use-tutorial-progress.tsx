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

export type { TutorialAnnotation, TutorialStroke };

/**
 * 教程进度（T9.8 / T10.1）
 *
 * localStorage key: kg:tutorial:v1:{tutorialKey}
 * 资料分析仍是 kg:tutorial:v1:ziliaofenxi，旧进度可读。
 * 只存个人学习状态，不写数据库、不上传。
 */

export function tutorialProgressKey(tutorialKey: string): string {
  return `kg:tutorial:v1:${tutorialKey}`;
}

/** 兼容旧代码；资料分析 key 与历史值完全一致 */
export const TUTORIAL_PROGRESS_KEY = tutorialProgressKey("ziliaofenxi");

export interface TutorialAnswer {
  choice: string;
  correct: boolean;
  at: number;
}

export interface TutorialProgress {
  lastPageId: string | null;
  pages: Record<string, { readAt: number; percent: number }>;
  answers: Record<string, TutorialAnswer>;
  bookmarks: string[];
  favorites: string[];
  notes: Record<string, { text: string; updatedAt: number }>;
  annotations: Record<string, TutorialAnnotation>;
}

export function emptyProgress(): TutorialProgress {
  return {
    lastPageId: null,
    pages: {},
    answers: {},
    bookmarks: [],
    favorites: [],
    notes: {},
    annotations: {},
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** 容错读取：未知字段忽略，缺失字段补默认值 */
export function parseProgress(raw: string | null): TutorialProgress {
  if (!raw) return emptyProgress();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptyProgress();
  }
  if (!isRecord(parsed)) return emptyProgress();

  const base = emptyProgress();
  return {
    lastPageId:
      typeof parsed.lastPageId === "string" ? parsed.lastPageId : base.lastPageId,
    pages: isRecord(parsed.pages)
      ? (parsed.pages as TutorialProgress["pages"])
      : base.pages,
    answers: isRecord(parsed.answers)
      ? (parsed.answers as TutorialProgress["answers"])
      : base.answers,
    bookmarks: Array.isArray(parsed.bookmarks)
      ? parsed.bookmarks.filter((item): item is string => typeof item === "string")
      : base.bookmarks,
    favorites: Array.isArray(parsed.favorites)
      ? parsed.favorites.filter((item): item is string => typeof item === "string")
      : base.favorites,
    notes: isRecord(parsed.notes)
      ? (parsed.notes as TutorialProgress["notes"])
      : base.notes,
    annotations: isRecord(parsed.annotations)
      ? (parsed.annotations as TutorialProgress["annotations"])
      : base.annotations,
  };
}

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
  setAnswer: (blockId: string, answer: TutorialAnswer) => void;
  clearAnswer: (blockId: string) => void;
  clearAnswers: (blockIds: string[]) => void;
  toggleBookmark: (pageId: string) => void;
  toggleFavorite: (blockId: string) => void;
  setNote: (blockId: string, text: string) => void;
  setAnnotation: (
    blockId: string,
    strokes: TutorialStroke[],
    aspect?: number,
  ) => void;
  exportProgress: () => string;
}

const TutorialProgressContext = createContext<TutorialProgressValue | null>(
  null,
);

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
    setProgress((prev) =>
      prev.lastPageId === pageId ? prev : { ...prev, lastPageId: pageId },
    );
  }, []);

  const markPageRead = useCallback((pageId: string, percent = 100) => {
    setProgress((prev) => {
      const existing = prev.pages[pageId];
      if (existing && existing.percent >= percent) return prev;
      return {
        ...prev,
        pages: {
          ...prev.pages,
          [pageId]: { readAt: Date.now(), percent },
        },
      };
    });
  }, []);

  const setAnswer = useCallback((blockId: string, answer: TutorialAnswer) => {
    setProgress((prev) => ({
      ...prev,
      answers: { ...prev.answers, [blockId]: answer },
    }));
  }, []);

  const clearAnswer = useCallback((blockId: string) => {
    setProgress((prev) => {
      if (!(blockId in prev.answers)) return prev;
      const answers = { ...prev.answers };
      delete answers[blockId];
      return { ...prev, answers };
    });
  }, []);

  const clearAnswers = useCallback((blockIds: string[]) => {
    setProgress((prev) => {
      const answers = { ...prev.answers };
      let changed = false;
      for (const blockId of blockIds) {
        if (blockId in answers) {
          delete answers[blockId];
          changed = true;
        }
      }
      return changed ? { ...prev, answers } : prev;
    });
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
      clearAnswer,
      clearAnswers,
      toggleBookmark,
      toggleFavorite,
      setNote,
      setAnnotation,
      exportProgress,
    }),
    [
      ready,
      progress,
      setLastPage,
      markPageRead,
      setAnswer,
      clearAnswer,
      clearAnswers,
      toggleBookmark,
      toggleFavorite,
      setNote,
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

export function useTutorialProgress(): TutorialProgressValue {
  const context = useContext(TutorialProgressContext);
  if (!context) {
    throw new Error("useTutorialProgress 必须在 TutorialProgressProvider 内使用");
  }
  return context;
}
