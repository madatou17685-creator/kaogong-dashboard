"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  AttemptSource,
  CourseLearningSnapshot,
  LearningErrorTag,
  LearningLessonState,
  LearningQuestionState,
  LessonStatus,
} from "@kg/db";
import { mergeLearningSnapshotOnSync } from "@/lib/learning-snapshot-merge";

const STATUS_RANK: Record<LessonStatus, number> = {
  unstarted: 0,
  methods_read: 1,
  mastered: 2,
};

const INTERVAL_DAYS = [3, 7, 14] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

function emptyQuestionState(
  courseKey: string,
  questionId: string,
  lessonId: string | null,
): LearningQuestionState {
  return {
    courseKey,
    questionId,
    lessonId,
    currentChoice: null,
    currentCorrect: null,
    currentAt: null,
    draftChoice: null,
    draftExcludedKeys: [],
    draftPayload: null,
    favorite: false,
    errorTags: [],
    dueAt: null,
    streak: 0,
    firstAttemptUntraceable: false,
    lapses: 0,
    leech: false,
    fsrsStabilityDays: null,
    fsrsDifficulty: null,
    fsrsState: null,
    attemptCount: 0,
    firstAttemptCorrect: null,
    latestAttemptCorrect: null,
    latestAttemptAt: null,
  };
}

function emptyLessonState(
  courseKey: string,
  lessonId: string,
): LearningLessonState {
  return {
    courseKey,
    lessonId,
    status: "unstarted",
    readPercent: 0,
    bookmarked: false,
    lastVisitedAt: null,
    methodsReadAt: null,
    masteredAt: null,
  };
}

function computeNextSchedule(
  prevStreak: number,
  prevDueAt: number | null,
  correct: boolean,
  at: number,
): { streak: number; dueAt: number | null } {
  if (!correct) {
    return { streak: 0, dueAt: at + DAY_MS };
  }
  const hadSchedule = prevDueAt !== null || prevStreak > 0;
  if (!hadSchedule) {
    return { streak: 0, dueAt: null };
  }
  const nextStreak = prevStreak + 1;
  if (nextStreak > INTERVAL_DAYS.length) {
    return { streak: nextStreak, dueAt: null };
  }
  const days = INTERVAL_DAYS[nextStreak - 1] ?? 14;
  return { streak: nextStreak, dueAt: at + days * DAY_MS };
}

export interface LearningSessionContextValue {
  snapshot: CourseLearningSnapshot;
  syncError: string | null;
  dismissSyncError: () => void;
  recordVisit: (lessonId: string) => void;
  setLessonStatus: (
    lessonId: string,
    status: LessonStatus,
    readPercent?: number,
    options?: { allowDowngrade?: boolean },
  ) => void;
  toggleBookmark: (lessonId: string) => void;
  submitAnswer: (input: {
    questionId: string;
    lessonId: string;
    source?: AttemptSource;
    choice: string;
    correct: boolean;
    durationMs?: number | null;
  }) => void;
  saveDraft: (input: {
    questionId: string;
    lessonId: string;
    choice: string | null;
    excludedKeys: string[];
    payload?: string | null;
  }) => void;
  redoQuestions: (questionIds: string[]) => void;
  setErrorTags: (questionId: string, tags: LearningErrorTag[]) => void;
  toggleFavorite: (questionId: string, lessonId?: string) => void;
  saveNote: (targetId: string, text: string, lessonId?: string) => void;
  saveAnnotation: (
    targetId: string,
    strokesJson: string,
    aspect?: number | null,
  ) => void;
  saveInteractiveBlock: (input: {
    blockId: string;
    lessonId: string;
    choice: string;
    correct: boolean;
    payloadJson?: string | null;
  }) => void;
  clearInteractiveBlocks: (blockIds: string[]) => void;
}

const LearningSessionContext =
  createContext<LearningSessionContextValue | null>(null);

export function LearningSessionProvider({
  initialSnapshot,
  children,
}: {
  initialSnapshot: CourseLearningSnapshot;
  children: ReactNode;
}) {
  const [snapshot, setSnapshot] =
    useState<CourseLearningSnapshot>(initialSnapshot);
  const [prevInitialSnapshot, setPrevInitialSnapshot] =
    useState<CourseLearningSnapshot>(initialSnapshot);
  if (prevInitialSnapshot !== initialSnapshot) {
    setPrevInitialSnapshot(initialSnapshot);
    setSnapshot((prev) => mergeLearningSnapshotOnSync(prev, initialSnapshot));
  }
  const [syncError, setSyncError] = useState<string | null>(null);
  const annotationChainsRef = useRef<Map<string, Promise<void>>>(new Map());

  const courseKey = snapshot.courseKey;

  const postLearning = useCallback(
    async (
      payload: Record<string, unknown>,
      onServerResult?: (data: Record<string, unknown>) => void,
    ) => {
      try {
        const body = JSON.stringify(payload);
        const useKeepalive = body.length <= 60_000;
        const res = await fetch("/api/learning", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          ...(useKeepalive ? { keepalive: true } : {}),
        });
        if (!res.ok) {
          const errJson = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(errJson?.error ?? `HTTP ${res.status}`);
        }
        const data = (await res.json()) as Record<string, unknown>;
        setSyncError(null);
        onServerResult?.(data);
      } catch (err) {
        setSyncError(
          `学习进度保存失败（${err instanceof Error ? err.message : "网络错误"}），请刷新或重试`,
        );
      }
    },
    [],
  );

  const dismissSyncError = useCallback(() => setSyncError(null), []);

  const recordVisit = useCallback(
    (lessonId: string) => {
      const at = Date.now();
      setSnapshot((prev) => {
        const cur = prev.lessons[lessonId] ?? emptyLessonState(courseKey, lessonId);
        return {
          ...prev,
          lastLessonId: lessonId,
          lastVisitedAt: at,
          lessons: {
            ...prev.lessons,
            [lessonId]: { ...cur, lastVisitedAt: at },
          },
        };
      });
      void postLearning({ action: "visit", courseKey, lessonId, at });
    },
    [courseKey, postLearning],
  );

  const setLessonStatus = useCallback(
    (
      lessonId: string,
      status: LessonStatus,
      readPercent?: number,
      options?: { allowDowngrade?: boolean },
    ) => {
      const at = Date.now();
      const allowDowngrade = options?.allowDowngrade === true;
      setSnapshot((prev) => {
        const cur = prev.lessons[lessonId] ?? emptyLessonState(courseKey, lessonId);
        const nextStatus =
          allowDowngrade || STATUS_RANK[status] > STATUS_RANK[cur.status]
            ? status
            : cur.status;
        return {
          ...prev,
          lessons: {
            ...prev.lessons,
            [lessonId]: {
              ...cur,
              status: nextStatus,
              readPercent: allowDowngrade
                ? (readPercent ?? cur.readPercent)
                : Math.max(cur.readPercent, readPercent ?? cur.readPercent),
              methodsReadAt:
                nextStatus === "unstarted"
                  ? null
                  : (cur.methodsReadAt ?? (STATUS_RANK[nextStatus] >= 1 ? at : null)),
              masteredAt:
                nextStatus === "mastered" ? (cur.masteredAt ?? at) : null,
            },
          },
        };
      });
      void postLearning({
        action: "lesson-status",
        courseKey,
        lessonId,
        status,
        ...(readPercent !== undefined ? { readPercent } : {}),
        ...(allowDowngrade ? { allowDowngrade: true } : {}),
        at,
      });
    },
    [courseKey, postLearning],
  );

  const toggleBookmark = useCallback(
    (lessonId: string) => {
      setSnapshot((prev) => {
        const cur = prev.lessons[lessonId] ?? emptyLessonState(courseKey, lessonId);
        return {
          ...prev,
          lessons: {
            ...prev.lessons,
            [lessonId]: { ...cur, bookmarked: !cur.bookmarked },
          },
        };
      });
      void postLearning({ action: "bookmark", courseKey, lessonId });
    },
    [courseKey, postLearning],
  );

  const submitAnswer = useCallback(
    (input: {
      questionId: string;
      lessonId: string;
      source?: AttemptSource;
      choice: string;
      correct: boolean;
      durationMs?: number | null;
    }) => {
      const at = Date.now();
      setSnapshot((prev) => {
        const cur =
          prev.questions[input.questionId] ??
          emptyQuestionState(courseKey, input.questionId, input.lessonId);
        const nextSched = computeNextSchedule(
          cur.streak,
          cur.dueAt,
          input.correct,
          at,
        );
        const nextCount = cur.attemptCount + 1;
        return {
          ...prev,
          questions: {
            ...prev.questions,
            [input.questionId]: {
              ...cur,
              lessonId: cur.lessonId ?? input.lessonId,
              currentChoice: input.choice,
              currentCorrect: input.correct,
              currentAt: at,
              draftChoice: null,
              draftExcludedKeys: [],
              draftPayload: null,
              dueAt: nextSched.dueAt,
              streak: nextSched.streak,
              attemptCount: nextCount,
              firstAttemptCorrect:
                cur.firstAttemptCorrect ?? input.correct,
              latestAttemptCorrect: input.correct,
              latestAttemptAt: at,
            },
          },
        };
      });

      void postLearning(
        {
          action: "answer",
          courseKey,
          questionId: input.questionId,
          lessonId: input.lessonId,
          source: input.source ?? "lesson",
          choice: input.choice,
          correct: input.correct,
          durationMs: input.durationMs ?? null,
          at,
        },
        (data) => {
          const streak =
            typeof data.streak === "number" ? data.streak : undefined;
          const dueAt =
            typeof data.dueAt === "number" || data.dueAt === null
              ? data.dueAt
              : undefined;
          const lapses =
            typeof data.lapses === "number" ? data.lapses : undefined;
          const leech =
            typeof data.leech === "boolean" ? data.leech : undefined;
          const fsrsStabilityDays =
            typeof data.stabilityDays === "number" || data.stabilityDays === null
              ? data.stabilityDays
              : undefined;
          const fsrsDifficulty =
            typeof data.difficulty === "number" || data.difficulty === null
              ? data.difficulty
              : undefined;
          const fsrsState =
            typeof data.fsrsState === "number" || data.fsrsState === null
              ? data.fsrsState
              : undefined;
          if (
            streak !== undefined ||
            dueAt !== undefined ||
            lapses !== undefined ||
            leech !== undefined ||
            fsrsStabilityDays !== undefined
          ) {
            setSnapshot((prev) => {
              const cur = prev.questions[input.questionId];
              if (!cur) return prev;
              return {
                ...prev,
                questions: {
                  ...prev.questions,
                  [input.questionId]: {
                    ...cur,
                    ...(streak !== undefined ? { streak } : {}),
                    ...(dueAt !== undefined ? { dueAt } : {}),
                    ...(lapses !== undefined ? { lapses } : {}),
                    ...(leech !== undefined ? { leech } : {}),
                    ...(fsrsStabilityDays !== undefined
                      ? { fsrsStabilityDays }
                      : {}),
                    ...(fsrsDifficulty !== undefined ? { fsrsDifficulty } : {}),
                    ...(fsrsState !== undefined ? { fsrsState } : {}),
                  },
                },
              };
            });
          }
        },
      );
    },
    [courseKey, postLearning],
  );

  const saveDraft = useCallback(
    (input: {
      questionId: string;
      lessonId: string;
      choice: string | null;
      excludedKeys: string[];
      payload?: string | null;
    }) => {
      const at = Date.now();
      setSnapshot((prev) => {
        const cur =
          prev.questions[input.questionId] ??
          emptyQuestionState(courseKey, input.questionId, input.lessonId);
        return {
          ...prev,
          questions: {
            ...prev.questions,
            [input.questionId]: {
              ...cur,
              lessonId: cur.lessonId ?? input.lessonId,
              draftChoice: input.choice,
              draftExcludedKeys: input.excludedKeys,
              draftPayload: input.payload ?? null,
            },
          },
        };
      });
      void postLearning({
        action: "draft",
        courseKey,
        questionId: input.questionId,
        lessonId: input.lessonId,
        choice: input.choice,
        excludedKeys: input.excludedKeys,
        payload: input.payload ?? null,
        at,
      });
    },
    [courseKey, postLearning],
  );

  const redoQuestions = useCallback(
    (questionIds: string[]) => {
      if (questionIds.length === 0) return;
      setSnapshot((prev) => {
        const nextQuestions = { ...prev.questions };
        for (const qid of questionIds) {
          const cur = nextQuestions[qid];
          if (!cur) continue;
          nextQuestions[qid] = {
            ...cur,
            currentChoice: null,
            currentCorrect: null,
            currentAt: null,
            draftChoice: null,
            draftExcludedKeys: [],
            draftPayload: null,
          };
        }
        return { ...prev, questions: nextQuestions };
      });
      void postLearning({ action: "redo", courseKey, questionIds });
    },
    [courseKey, postLearning],
  );

  const setErrorTags = useCallback(
    (questionId: string, tags: LearningErrorTag[]) => {
      const at = Date.now();
      setSnapshot((prev) => {
        const cur =
          prev.questions[questionId] ??
          emptyQuestionState(courseKey, questionId, null);
        return {
          ...prev,
          questions: {
            ...prev.questions,
            [questionId]: { ...cur, errorTags: tags },
          },
        };
      });
      void postLearning(
        {
          action: "error-tags",
          courseKey,
          questionId,
          tags,
          at,
        },
        (data) => {
          const sched =
            data.schedule &&
            typeof data.schedule === "object" &&
            !Array.isArray(data.schedule)
              ? (data.schedule as Record<string, unknown>)
              : null;
          if (!sched) return;
          const streak =
            typeof sched.streak === "number" ? sched.streak : undefined;
          const dueAt =
            typeof sched.dueAt === "number" || sched.dueAt === null
              ? sched.dueAt
              : undefined;
          const lapses =
            typeof sched.lapses === "number" ? sched.lapses : undefined;
          const leech =
            typeof sched.leech === "boolean" ? sched.leech : undefined;
          const fsrsStabilityDays =
            typeof sched.stabilityDays === "number" ||
            sched.stabilityDays === null
              ? sched.stabilityDays
              : undefined;
          const fsrsDifficulty =
            typeof sched.difficulty === "number" || sched.difficulty === null
              ? sched.difficulty
              : undefined;
          const fsrsState =
            typeof sched.fsrsState === "number" || sched.fsrsState === null
              ? sched.fsrsState
              : undefined;
          setSnapshot((prev) => {
            const cur = prev.questions[questionId];
            if (!cur) return prev;
            return {
              ...prev,
              questions: {
                ...prev.questions,
                [questionId]: {
                  ...cur,
                  ...(streak !== undefined ? { streak } : {}),
                  ...(dueAt !== undefined ? { dueAt } : {}),
                  ...(lapses !== undefined ? { lapses } : {}),
                  ...(leech !== undefined ? { leech } : {}),
                  ...(fsrsStabilityDays !== undefined
                    ? { fsrsStabilityDays }
                    : {}),
                  ...(fsrsDifficulty !== undefined ? { fsrsDifficulty } : {}),
                  ...(fsrsState !== undefined ? { fsrsState } : {}),
                },
              },
            };
          });
        },
      );
    },
    [courseKey, postLearning],
  );

  const toggleFavorite = useCallback(
    (questionId: string, lessonId?: string) => {
      setSnapshot((prev) => {
        const cur =
          prev.questions[questionId] ??
          emptyQuestionState(courseKey, questionId, lessonId ?? null);
        return {
          ...prev,
          questions: {
            ...prev.questions,
            [questionId]: { ...cur, favorite: !cur.favorite },
          },
        };
      });
      void postLearning({
        action: "favorite",
        courseKey,
        questionId,
        ...(lessonId ? { lessonId } : {}),
      });
    },
    [courseKey, postLearning],
  );

  const saveNote = useCallback(
    (targetId: string, text: string, lessonId?: string) => {
      const at = Date.now();
      setSnapshot((prev) => {
        const nextNotes = { ...prev.notes };
        if (text.trim().length === 0) {
          delete nextNotes[targetId];
        } else {
          nextNotes[targetId] = {
            courseKey,
            targetId,
            lessonId: lessonId ?? null,
            noteText: text,
            updatedAt: at,
          };
        }
        return { ...prev, notes: nextNotes };
      });
      void postLearning({
        action: "note",
        courseKey,
        targetId,
        text,
        ...(lessonId ? { lessonId } : {}),
        at,
      });
    },
    [courseKey, postLearning],
  );

  const saveAnnotation = useCallback(
    (targetId: string, strokesJson: string, aspect?: number | null) => {
      const at = Date.now();
      setSnapshot((prev) => {
        const nextAnnotations = { ...prev.annotations };
        if (strokesJson === "[]" || strokesJson.trim().length === 0) {
          delete nextAnnotations[targetId];
        } else {
          nextAnnotations[targetId] = {
            courseKey,
            targetId,
            strokesJson,
            aspect: aspect ?? null,
            updatedAt: at,
          };
        }
        return { ...prev, annotations: nextAnnotations };
      });
      const prevChain =
        annotationChainsRef.current.get(targetId) ?? Promise.resolve();
      const nextChain = prevChain
        .catch(() => undefined)
        .then(() =>
          postLearning({
            action: "annotation",
            courseKey,
            targetId,
            strokesJson,
            aspect: aspect ?? null,
            at,
          }),
        );
      annotationChainsRef.current.set(targetId, nextChain);
    },
    [courseKey, postLearning],
  );

  const saveInteractiveBlock = useCallback(
    (input: {
      blockId: string;
      lessonId: string;
      choice: string;
      correct: boolean;
      payloadJson?: string | null;
    }) => {
      const at = Date.now();
      setSnapshot((prev) => ({
        ...prev,
        interactiveBlocks: {
          ...prev.interactiveBlocks,
          [input.blockId]: {
            courseKey,
            blockId: input.blockId,
            lessonId: input.lessonId,
            choice: input.choice,
            correct: input.correct,
            payloadJson: input.payloadJson ?? null,
            updatedAt: at,
          },
        },
      }));
      void postLearning({
        action: "interactive-block",
        mode: "save",
        courseKey,
        blockId: input.blockId,
        lessonId: input.lessonId,
        choice: input.choice,
        correct: input.correct,
        payloadJson: input.payloadJson ?? null,
        at,
      });
    },
    [courseKey, postLearning],
  );

  const clearInteractiveBlocks = useCallback(
    (blockIds: string[]) => {
      if (blockIds.length === 0) return;
      setSnapshot((prev) => {
        const nextBlocks = { ...prev.interactiveBlocks };
        for (const id of blockIds) delete nextBlocks[id];
        return { ...prev, interactiveBlocks: nextBlocks };
      });
      void postLearning({
        action: "interactive-block",
        mode: "clear",
        courseKey,
        blockIds,
      });
    },
    [courseKey, postLearning],
  );

  const value = useMemo<LearningSessionContextValue>(
    () => ({
      snapshot,
      syncError,
      dismissSyncError,
      recordVisit,
      setLessonStatus,
      toggleBookmark,
      submitAnswer,
      saveDraft,
      redoQuestions,
      setErrorTags,
      toggleFavorite,
      saveNote,
      saveAnnotation,
      saveInteractiveBlock,
      clearInteractiveBlocks,
    }),
    [
      snapshot,
      syncError,
      dismissSyncError,
      recordVisit,
      setLessonStatus,
      toggleBookmark,
      submitAnswer,
      saveDraft,
      redoQuestions,
      setErrorTags,
      toggleFavorite,
      saveNote,
      saveAnnotation,
      saveInteractiveBlock,
      clearInteractiveBlocks,
    ],
  );

  return (
    <LearningSessionContext.Provider value={value}>
      {children}
    </LearningSessionContext.Provider>
  );
}

export function useOptionalLearningSession(): LearningSessionContextValue | null {
  return useContext(LearningSessionContext);
}

export function useLearningSession(): LearningSessionContextValue {
  const ctx = useContext(LearningSessionContext);
  if (!ctx) {
    throw new Error("useLearningSession 必须在 LearningSessionProvider 内使用");
  }
  return ctx;
}
