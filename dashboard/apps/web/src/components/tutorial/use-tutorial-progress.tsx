"use client";

import { createContext, useContext } from "react";
import type { TutorialAnnotation, TutorialStroke } from "@/lib/annotation/ink";
import type {
  TutorialAnswerInput,
  TutorialDraft,
  TutorialErrorTag,
  TutorialProgress,
} from "@/lib/tutorial-learning";

export type { TutorialAnnotation, TutorialStroke };
export type {
  TutorialAnswer,
  TutorialAttempt,
  TutorialDraft,
  TutorialErrorTag,
  TutorialProgress,
} from "@/lib/tutorial-learning";

export interface TutorialProgressValue {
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

export function useOptionalTutorialProgress(): TutorialProgressValue | null {
  return useContext(TutorialProgressContext);
}

export function useTutorialProgress(): TutorialProgressValue {
  const context = useContext(TutorialProgressContext);
  if (!context) {
    throw new Error("useTutorialProgress 必须在 LearningSessionProgressBridge 内使用");
  }
  return context;
}
