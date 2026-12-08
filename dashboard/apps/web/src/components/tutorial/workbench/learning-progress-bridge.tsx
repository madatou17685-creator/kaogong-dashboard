"use client";

import { useMemo, type ReactNode } from "react";
import { sanitizeStrokes, type TutorialAnnotation, type TutorialStroke } from "@/lib/annotation/ink";
import { emptyProgress, type TutorialProgress } from "@/lib/tutorial-learning";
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

  const bridgedAnnotations = useMemo<Record<string, TutorialAnnotation>>(() => {
    const out: Record<string, TutorialAnnotation> = {};
    for (const [targetId, ann] of Object.entries(snapshot.annotations)) {
      try {
        const parsed: unknown = JSON.parse(ann.strokesJson);
        if (!Array.isArray(parsed)) continue;
        const strokes = sanitizeStrokes(parsed);
        if (strokes.length === 0) continue;
        out[targetId] = {
          strokes,
          ...(ann.aspect !== null && Number.isFinite(ann.aspect) && ann.aspect > 0
            ? { aspect: ann.aspect }
            : {}),
          updatedAt: ann.updatedAt,
        };
      } catch {
        // 损坏笔画静默跳过
      }
    }
    return out;
  }, [snapshot.annotations]);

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

    for (const [blockId, bState] of Object.entries(
      snapshot.interactiveBlocks ?? {},
    )) {
      base.answers[blockId] = {
        choice: bState.choice,
        correct: bState.correct,
        at: bState.updatedAt,
      };
    }

    for (const [qid, qState] of Object.entries(snapshot.questions)) {
      if (
        qState.currentChoice !== null &&
        qState.currentCorrect !== null &&
        !base.answers[qid]
      ) {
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
      if (
        qState.draftChoice !== null ||
        qState.draftExcludedKeys.length > 0 ||
        qState.draftPayload !== null
      ) {
        base.drafts[qid] = {
          choice: qState.draftChoice,
          excludedKeys: qState.draftExcludedKeys,
          updatedAt: qState.latestAttemptAt ?? qState.currentAt ?? Date.now(),
          ...(qState.draftPayload !== null
            ? { payload: qState.draftPayload }
            : {}),
        };
      }
    }

    for (const [targetId, note] of Object.entries(snapshot.notes)) {
      base.notes[targetId] = {
        text: note.noteText,
        updatedAt: note.updatedAt,
      };
    }

    base.annotations = bridgedAnnotations;

    return base;
  }, [
    bridgedAnnotations,
    snapshot.interactiveBlocks,
    snapshot.lastLessonId,
    snapshot.lastVisitedAt,
    snapshot.lessons,
    snapshot.notes,
    snapshot.questions,
  ]);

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
        session.saveInteractiveBlock({
          blockId,
          lessonId,
          choice: answer.choice,
          correct: answer.correct,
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
      clearAnswer: (blockId: string) =>
        session.clearInteractiveBlocks([blockId]),
      clearAnswers: (blockIds: string[]) =>
        session.clearInteractiveBlocks(blockIds),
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
