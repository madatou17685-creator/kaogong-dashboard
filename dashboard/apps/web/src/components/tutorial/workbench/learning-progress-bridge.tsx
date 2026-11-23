"use client";

import { useMemo, type ReactNode } from "react";
import type { TutorialStroke } from "@/lib/annotation/ink";
import { emptyProgress, parseProgress, type TutorialProgress } from "@/lib/tutorial-learning";
import { TutorialProgressContext } from "@/components/tutorial/use-tutorial-progress";
import { useLearningSession } from "@/components/tutorial/workbench/use-learning-session";

/**
 * 将 `learning.db` 的 LearningSession 适配为既有交互子组件
 *（ArgumentStructure / ArgumentSort / AnnotationCanvas）所需的 TutorialProgressContext。
 * 全程零 localStorage 读写，所有提交直写 learning.db。
 */
export function LearningSessionProgressBridge({
  lessonId,
  children,
}: {
  lessonId: string;
  children: ReactNode;
}) {
  const session = useLearningSession();
  const { snapshot } = session;

  const bridgedProgress = useMemo<TutorialProgress>(() => {
    const base = emptyProgress();
    base.lastPageId = snapshot.lastLessonId;
    base.lastVisitedAt = snapshot.lastVisitedAt;

    for (const [lid, lState] of Object.entries(snapshot.lessons)) {
      if (lState.methodsReadAt || lState.lastVisitedAt) {
        base.pages[lid] = {
          readAt: lState.methodsReadAt ?? lState.lastVisitedAt ?? Date.now(),
          percent: lState.readPercent,
        };
      }
      if (lState.bookmarked) base.bookmarks.push(lid);
    }

    for (const [qid, qState] of Object.entries(snapshot.questions)) {
      if (qState.currentChoice !== null && qState.currentCorrect !== null) {
        base.answers[qid] = {
          choice: qState.currentChoice,
          correct: qState.currentCorrect,
          at: qState.currentAt ?? qState.latestAttemptAt ?? Date.now(),
        };
      }
      if (qState.favorite) base.favorites.push(qid);
      if (qState.errorTags.length > 0) {
        base.errorTags[qid] = {
          tags: qState.errorTags,
          updatedAt: qState.latestAttemptAt ?? Date.now(),
        };
      }
    }

    for (const [targetId, note] of Object.entries(snapshot.notes)) {
      base.notes[targetId] = {
        text: note.noteText,
        updatedAt: note.updatedAt,
      };
    }

    const rawAnn: Record<string, unknown> = {};
    for (const [targetId, ann] of Object.entries(snapshot.annotations)) {
      try {
        rawAnn[targetId] = {
          strokes: JSON.parse(ann.strokesJson),
          aspect: ann.aspect ?? undefined,
          updatedAt: ann.updatedAt,
        };
      } catch {
        // 损坏笔画静默跳过
      }
    }
    base.annotations = parseProgress(
      JSON.stringify({ schemaVersion: 3, annotations: rawAnn }),
    ).annotations;

    return base;
  }, [snapshot]);

  const value = useMemo(
    () => ({
      ready: true,
      progress: bridgedProgress,
      setLastPage: (pageId: string) => session.recordVisit(pageId),
      markPageRead: (pageId: string, percent?: number) =>
        session.setLessonStatus(pageId, "methods_read", percent),
      setAnswer: (
        blockId: string,
        answer: { choice: string; correct: boolean; durationMs?: number },
      ) =>
        session.submitAnswer({
          questionId: blockId,
          lessonId,
          source: "lesson",
          choice: answer.choice,
          correct: answer.correct,
          durationMs: answer.durationMs ?? null,
        }),
      setDraft: (
        blockId: string,
        draft: { choice: string | null; excludedKeys: string[]; payload?: string },
      ) =>
        session.saveDraft({
          questionId: blockId,
          lessonId,
          choice: draft.choice,
          excludedKeys: draft.excludedKeys,
          payload: draft.payload ?? null,
        }),
      clearAnswer: (blockId: string) => session.redoQuestions([blockId]),
      clearAnswers: (blockIds: string[]) => session.redoQuestions(blockIds),
      toggleBookmark: (pageId: string) => session.toggleBookmark(pageId),
      toggleFavorite: (blockId: string) => session.toggleFavorite(blockId, lessonId),
      setNote: (blockId: string, text: string) =>
        session.saveNote(blockId, text, lessonId),
      setErrorTags: (blockId: string, tags: readonly ("不会" | "方法不熟" | "审题" | "计算" | "粗心")[]) =>
        session.setErrorTags(blockId, [...tags]),
      clearErrorTags: (blockId: string) => session.setErrorTags(blockId, []),
      setAnnotation: (
        blockId: string,
        strokes: TutorialStroke[],
        aspect?: number,
      ) =>
        session.saveAnnotation(
          blockId,
          JSON.stringify(strokes),
          aspect ?? null,
        ),
      exportProgress: () => JSON.stringify(snapshot),
    }),
    [bridgedProgress, lessonId, session, snapshot],
  );

  return (
    <TutorialProgressContext.Provider value={value}>
      {children}
    </TutorialProgressContext.Provider>
  );
}
