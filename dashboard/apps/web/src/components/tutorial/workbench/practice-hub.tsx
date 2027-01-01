"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookMarked,
  ChevronDown,
  ChevronUp,
  Play,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import type {
  AttemptSource,
  LearningDrillRunRecord,
  LearningQuestionState,
} from "@kg/db";
import { getExamPreset, getModuleSpeedBudgetSec } from "@kg/db/exam-presets";
import {
  PracticeQuestionView,
  type PracticeQuestionSessionAdapter,
} from "@/components/tutorial/workbench/practice-question-view";
import { RecognitionDrillCard } from "@/components/tutorial/workbench/recognition-drill-card";
import { PracticeCountdownBadge } from "@/components/tutorial/workbench/practice-countdown-badge";
import {
  createEmptyQuestionState,
  MODE_OPTIONS,
} from "@/components/tutorial/workbench/practice-hub-helpers";
import {
  PracticeConfigConsole,
  PracticeModeTabs,
  PracticeReadyCard,
  PracticeRecentRuns,
} from "@/components/tutorial/workbench/practice-setup-panel";
import { PracticeSummaryPanel } from "@/components/tutorial/workbench/practice-summary-panel";
import { PageHeader } from "@/components/ui/page-header";
import {
  HotkeyHelpButton,
  type HotkeyHelpItem,
} from "@/components/workbench/hotkey-help-button";
import { cn } from "@/lib/cn";
import { useDrillShortcuts } from "@/lib/hooks/use-drill-shortcuts";
import type { PracticeMode, PracticeQueueItem } from "@/lib/practice-engine";
import type { PracticeHomeData } from "@/lib/queries/tutorial-practice";

interface PracticeHubResumeSnapshot {
  v: 1;
  mode: PracticeMode;
  courseKey: string;
  chapterTitle: string;
  errorTag: string;
  size: number;
  onlyFourOption: boolean;
  includeScheduled: boolean;
  favoritesOnly: boolean;
  queue: PracticeQueueItem[];
  poolTotal: number;
  cursor: number;
  questionStates: Record<string, LearningQuestionState>;
  questionNotes: Record<string, string>;
  scheduleNotes: Record<string, string>;
  recogResults: Record<
    string,
    { chosenKey: string; correct: boolean; durationMs: number }
  >;
  countdownInitialSec: number;
  sessionStartedAt: number;
  savedAt: number;
}

const PRACTICE_HOTKEYS: readonly HotkeyHelpItem[] = [
  { keys: ["A–E", "1–5"], label: "选中选项", hint: "题型秒判支持 A–D / 1–4" },
  { keys: ["Enter"], label: "提交判定 / 进下一题", hint: "未交先判，判后自动翻题" },
  { keys: ["←", "→"], label: "上一题 / 下一题" },
  { keys: ["P"], label: "开关手写草稿" },
  { keys: ["?"], label: "打开 / 关闭本速查卡" },
];

function buildPracticeResumeKey(params: {
  mode: PracticeMode;
  courseKey: string;
  chapterTitle: string;
  errorTag: string;
  favoritesOnly: boolean;
}): string {
  return `kg:practice:resume:v1:${params.mode}:${params.courseKey}:${params.chapterTitle}:${params.errorTag}:${params.favoritesOnly ? "fav" : "all"}`;
}

function readPracticeResume(key: string): PracticeHubResumeSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PracticeHubResumeSnapshot>;
    if (
      parsed.v !== 1 ||
      !Array.isArray(parsed.queue) ||
      parsed.queue.length === 0 ||
      typeof parsed.cursor !== "number"
    ) {
      return null;
    }
    return parsed as PracticeHubResumeSnapshot;
  } catch {
    return null;
  }
}

function writePracticeResume(
  key: string,
  snapshot: PracticeHubResumeSnapshot,
): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify(snapshot));
  } catch {
    // sessionStorage 满或禁用时静默跳过
  }
}

function clearPracticeResume(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // 忽略
  }
}

function formatHumanScheduleNote(input: {
  streak: number;
  dueAt: number | null;
  correct: boolean;
  rating?: string;
  intervalDays?: number | null;
  leech?: boolean;
  lapses?: number;
  examClamped?: boolean;
  graduated?: boolean;
}): string {
  const parts: string[] = [];
  if (!input.correct) {
    parts.push("已加入错题本 · 明天复测");
  } else if (input.graduated || (input.dueAt === null && input.streak > 0)) {
    parts.push("已熟练掌握 · 移出复习队列");
  } else if (input.dueAt !== null) {
    const days =
      typeof input.intervalDays === "number" && input.intervalDays > 0
        ? input.intervalDays
        : Math.max(
            1,
            Math.round((input.dueAt - Date.now()) / (24 * 60 * 60 * 1000)),
          );
    const prefix = input.rating === "hard" ? "已记入复盘 · " : "";
    parts.push(
      `${prefix}${days} 天后复测${input.examClamped ? "（已按考期收紧）" : ""}`,
    );
  } else {
    parts.push("本机已保存");
  }

  if (input.leech) {
    const lapseText =
      typeof input.lapses === "number" && input.lapses > 0
        ? `（累计错 ${input.lapses} 次）`
        : "";
    parts.push(`顽固错题${lapseText}，建议回原课重学方法`);
  }

  return parts.join(" · ");
}

export function PracticeHub({
  homeData,
  initialMode,
  initialCourse,
  initialChapter = null,
  initialErrorTag,
  initialFavoritesOnly,
  autoStart,
}: {
  homeData: PracticeHomeData;
  initialMode: PracticeMode;
  initialCourse: string;
  initialChapter?: string | null;
  initialErrorTag: string | null;
  initialFavoritesOnly: boolean;
  autoStart: boolean;
}) {
  const [mode, setMode] = useState<PracticeMode>(initialMode);
  const [courseKey, setCourseKey] = useState<string>(initialCourse);
  const [chapterTitle, setChapterTitle] = useState<string>(
    initialChapter ?? "",
  );
  const [errorTag, setErrorTag] = useState<string>(initialErrorTag ?? "");
  const [size, setSize] = useState<number>(10);
  const [onlyFourOption, setOnlyFourOption] = useState<boolean>(true);
  const [includeScheduled, setIncludeScheduled] = useState<boolean>(false);
  const [favoritesOnly, setFavoritesOnly] = useState<boolean>(
    initialFavoritesOnly,
  );
  const [enableTimer, setEnableTimer] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [queue, setQueue] = useState<PracticeQueueItem[]>([]);
  const [poolTotal, setPoolTotal] = useState<number>(0);
  const [hasFetched, setHasFetched] = useState<boolean>(false);
  const [configExpanded, setConfigExpanded] = useState<boolean>(false);
  const [cursor, setCursor] = useState<number>(0);

  const [questionStates, setQuestionStates] = useState<
    Record<string, LearningQuestionState>
  >({});
  const [questionNotes, setQuestionNotes] = useState<Record<string, string>>(
    {},
  );
  const [scheduleNotes, setScheduleNotes] = useState<Record<string, string>>(
    {},
  );
  const [recogResults, setRecogResults] = useState<
    Record<
      string,
      { chosenKey: string; correct: boolean; durationMs: number }
    >
  >({});
  const [recentRuns, setRecentRuns] = useState<LearningDrillRunRecord[]>(
    homeData.recentRuns,
  );

  const sessionStartedAtRef = useRef<number>(0);
  const sessionRunMetaRef = useRef<{ courseKey: string; mode: PracticeMode }>({
    courseKey: initialCourse,
    mode: initialMode,
  });
  const runRecordedRef = useRef<boolean>(false);
  const [countdownInitialSec, setCountdownInitialSec] = useState<number>(0);
  const [countdownResetKey, setCountdownResetKey] = useState<number>(0);
  const [resumedNotice, setResumedNotice] = useState<boolean>(false);

  const activeResumeKey = useMemo(
    () =>
      buildPracticeResumeKey({
        mode,
        courseKey,
        chapterTitle,
        errorTag,
        favoritesOnly,
      }),
    [chapterTitle, courseKey, errorTag, favoritesOnly, mode],
  );

  const activePreset = useMemo(
    () => getExamPreset(homeData.activePresetId) ?? undefined,
    [homeData.activePresetId],
  );

  const courseTitleMap = useMemo(
    () =>
      Object.fromEntries(homeData.courses.map((c) => [c.courseKey, c.title])),
    [homeData.courses],
  );

  const courseModuleMap = useMemo(
    () =>
      Object.fromEntries(
        homeData.courses.map((c) => [c.courseKey, c.moduleName]),
      ),
    [homeData.courses],
  );

  const activeCourseMeta = useMemo(
    () => homeData.courses.find((c) => c.courseKey === courseKey) ?? null,
    [courseKey, homeData.courses],
  );

  const [prevCourseKey, setPrevCourseKey] = useState<string>(courseKey);
  if (prevCourseKey !== courseKey) {
    setPrevCourseKey(courseKey);
    setChapterTitle("");
  }

  const postLearning = useCallback(
    async (
      payload: Record<string, unknown>,
      onOk?: (data: Record<string, unknown>) => void,
    ) => {
      try {
        const res = await fetch("/api/learning", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(err?.error ?? `HTTP ${res.status}`);
        }
        const data = (await res.json()) as Record<string, unknown>;
        setSyncError(null);
        onOk?.(data);
      } catch (err) {
        setSyncError(
          `保存学习记录失败（${err instanceof Error ? err.message : "网络错误"}）`,
        );
      }
    },
    [],
  );

  const startQueue = useCallback(
    async (override?: {
      mode?: PracticeMode;
      courseKey?: string;
      errorTag?: string;
      keypointPath?: string | null;
      size?: number;
      onlyIds?: string[];
      seed?: number;
      includeScheduled?: boolean;
    }) => {
      const targetMode = override?.mode ?? mode;
      const targetCourse = override?.courseKey ?? courseKey;
      const targetTag = override?.errorTag ?? errorTag;
      const targetKeypointPath = override?.keypointPath ?? null;
      const targetSize = override?.size ?? size;
      const targetIncludeScheduled =
        override?.includeScheduled ?? includeScheduled;

      setLoading(true);
      setLoadError(null);
      try {
        const params = new URLSearchParams();
        params.set("mode", targetMode);
        params.set("course", targetCourse);
        params.set("size", String(targetSize));
        if (chapterTitle && targetCourse !== "all" && targetCourse !== "exam") {
          params.set("chapter", chapterTitle);
        }
        if (targetTag) params.set("errorTag", targetTag);
        if (onlyFourOption) params.set("onlyFourOption", "1");
        if (targetIncludeScheduled) params.set("includeScheduled", "1");
        if (favoritesOnly) params.set("favoritesOnly", "1");
        if (targetKeypointPath) {
          params.set("keypointPath", targetKeypointPath);
        }
        params.set("seed", String(override?.seed ?? Date.now()));

        const res = await fetch(`/api/practice/queue?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(err?.error ?? `HTTP ${res.status}`);
        }
        const data = (await res.json()) as {
          items: PracticeQueueItem[];
          poolTotal: number;
          notes?: Record<string, string>;
        };

        let nextItems = data.items;
        if (override?.onlyIds && override.onlyIds.length > 0) {
          const allow = new Set(override.onlyIds);
          nextItems = data.items.filter((i) => allow.has(i.question.id));
        }

        const initialStates: Record<string, LearningQuestionState> = {};
        for (const item of nextItems) {
          initialStates[item.question.id] = createEmptyQuestionState(item);
        }

        const budgetSec = nextItems.reduce(
          (sum, item) =>
            sum +
            getModuleSpeedBudgetSec(
              courseModuleMap[item.question.courseKey] ?? "",
              activePreset,
            ),
          0,
        );

        sessionRunMetaRef.current = {
          courseKey: targetCourse,
          mode: targetMode,
        };
        setQueue(nextItems);
        setPoolTotal(data.poolTotal);
        setQuestionStates(initialStates);
        setQuestionNotes(data.notes ?? {});
        setScheduleNotes({});
        setRecogResults({});
        setCursor(0);
        setHasFetched(true);
        if (nextItems.length > 0) {
          setConfigExpanded(false);
        }
        sessionStartedAtRef.current = Date.now();
        runRecordedRef.current = false;
        setCountdownInitialSec(Math.max(60, Math.round(budgetSec)));
        setCountdownResetKey((k) => k + 1);
        setResumedNotice(false);
      } catch (err) {
        setLoadError(
          err instanceof Error ? err.message : "组卷失败，请稍后重试",
        );
      } finally {
        setLoading(false);
      }
    },
    [
      activePreset,
      chapterTitle,
      courseKey,
      courseModuleMap,
      errorTag,
      favoritesOnly,
      includeScheduled,
      mode,
      onlyFourOption,
      size,
    ],
  );

  useEffect(() => {
    const initialKey = buildPracticeResumeKey({
      mode: initialMode,
      courseKey: initialCourse,
      chapterTitle: initialChapter ?? "",
      errorTag: initialErrorTag ?? "",
      favoritesOnly: initialFavoritesOnly,
    });
    const timer = window.setTimeout(() => {
      const saved = readPracticeResume(initialKey);
      if (saved && saved.queue.length > 0) {
        const answeredCount =
          saved.mode === "recognize"
            ? Object.keys(saved.recogResults ?? {}).length
            : saved.queue.filter(
                (item) =>
                  saved.questionStates?.[item.question.id]?.currentChoice !=
                  null,
              ).length;
        if (answeredCount < saved.queue.length) {
          sessionRunMetaRef.current = {
            courseKey: saved.courseKey,
            mode: saved.mode,
          };
          sessionStartedAtRef.current =
            typeof saved.sessionStartedAt === "number" &&
            saved.sessionStartedAt > 0
              ? saved.sessionStartedAt
              : Date.now();
          runRecordedRef.current = false;
          setMode(saved.mode);
          setCourseKey(saved.courseKey);
          setChapterTitle(saved.chapterTitle);
          setErrorTag(saved.errorTag);
          setSize(saved.size);
          setOnlyFourOption(saved.onlyFourOption);
          setIncludeScheduled(saved.includeScheduled);
          setFavoritesOnly(saved.favoritesOnly);
          setQueue(saved.queue);
          setPoolTotal(saved.poolTotal);
          setQuestionStates(saved.questionStates ?? {});
          setQuestionNotes(saved.questionNotes ?? {});
          setScheduleNotes(saved.scheduleNotes ?? {});
          setRecogResults(saved.recogResults ?? {});
          setCursor(
            Math.max(0, Math.min(saved.queue.length - 1, saved.cursor)),
          );
          setCountdownInitialSec(saved.countdownInitialSec || 600);
          setCountdownResetKey((k) => k + 1);
          setHasFetched(true);
          setConfigExpanded(false);
          setResumedNotice(true);
          return;
        }
        clearPracticeResume(initialKey);
      }
      if (autoStart) {
        void startQueue();
      }
    }, 0);
    return () => window.clearTimeout(timer);
    // 仅在首次挂载按 URL 初始参数恢复进度或自动组卷一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentItem = queue[cursor] ?? null;

  const summary = useMemo(() => {
    const total = queue.length;
    if (mode === "recognize") {
      const answered = Object.keys(recogResults).length;
      const correct = Object.values(recogResults).filter((r) => r.correct).length;
      return {
        total,
        answered,
        correct,
        wrongItems: queue.filter((q) => {
          const r = recogResults[q.question.id];
          return r !== undefined && !r.correct;
        }),
      };
    }

    let answered = 0;
    let correct = 0;
    const wrongItems: PracticeQueueItem[] = [];
    for (const item of queue) {
      const st = questionStates[item.question.id];
      if (st && st.currentChoice !== null) {
        answered += 1;
        if (st.currentCorrect) correct += 1;
        else wrongItems.push(item);
      }
    }
    return { total, answered, correct, wrongItems };
  }, [mode, questionStates, queue, recogResults]);

  const isCompleted =
    hasFetched && summary.total > 0 && summary.answered === summary.total;

  // 刷新断点续做：进行中的组实时存入 sessionStorage，完成后清理
  useEffect(() => {
    if (!hasFetched) return;
    if (queue.length === 0 || isCompleted) {
      clearPracticeResume(activeResumeKey);
      return;
    }
    writePracticeResume(activeResumeKey, {
      v: 1,
      mode,
      courseKey,
      chapterTitle,
      errorTag,
      size,
      onlyFourOption,
      includeScheduled,
      favoritesOnly,
      queue,
      poolTotal,
      cursor,
      questionStates,
      questionNotes,
      scheduleNotes,
      recogResults,
      countdownInitialSec,
      sessionStartedAt: sessionStartedAtRef.current,
      savedAt: Date.now(),
    });
  }, [
    activeResumeKey,
    chapterTitle,
    countdownInitialSec,
    courseKey,
    cursor,
    errorTag,
    favoritesOnly,
    hasFetched,
    includeScheduled,
    isCompleted,
    mode,
    onlyFourOption,
    poolTotal,
    questionNotes,
    questionStates,
    queue,
    recogResults,
    scheduleNotes,
    size,
  ]);

  useEffect(() => {
    if (!isCompleted || runRecordedRef.current || summary.total === 0) return;
    runRecordedRef.current = true;
    const durationMs = Math.max(
      1000,
      Date.now() - sessionStartedAtRef.current,
    );
    const meta = sessionRunMetaRef.current;
    const run: LearningDrillRunRecord = {
      id: `pr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      courseKey: meta.courseKey,
      kind: `practice:${meta.mode}`,
      chapter: null,
      size: summary.total,
      correct: summary.correct,
      durationMs,
      at: Date.now(),
    };
    setRecentRuns((prev) => [run, ...prev].slice(0, 15));
    void postLearning({ action: "drill-run", run });
  }, [isCompleted, postLearning, summary.correct, summary.total]);

  const currentQuestionId = currentItem?.question.id ?? null;
  const currentQuestionState = currentQuestionId
    ? questionStates[currentQuestionId]
    : undefined;
  const currentQuestionNote = currentQuestionId
    ? (questionNotes[currentQuestionId] ?? "")
    : "";

  const currentSessionAdapter = useMemo<
    PracticeQuestionSessionAdapter | undefined
  >(() => {
    if (!currentItem) return undefined;
    return {
      questionState: currentQuestionState,
      submitAnswer: ({
        questionId,
        lessonId,
        source,
        choice,
        correct,
        durationMs,
      }) => {
        const at = Date.now();
        setQuestionStates((prev) => {
          const cur = prev[questionId] ?? createEmptyQuestionState(currentItem);
          return {
            ...prev,
            [questionId]: {
              ...cur,
              currentChoice: choice,
              currentCorrect: correct,
              currentAt: at,
              draftChoice: null,
              draftExcludedKeys: [],
              draftPayload: null,
              attemptCount: cur.attemptCount + 1,
              firstAttemptCorrect:
                cur.firstAttemptCorrect === null
                  ? correct
                  : cur.firstAttemptCorrect,
              latestAttemptCorrect: correct,
              latestAttemptAt: at,
            },
          };
        });

        void postLearning(
          {
            action: "answer",
            courseKey: currentItem.question.courseKey,
            questionId,
            lessonId,
            source: (source ?? "practice") as AttemptSource,
            choice,
            correct,
            durationMs: durationMs ?? null,
            at,
          },
          (res) => {
            const nextStreak = typeof res.streak === "number" ? res.streak : 0;
            const nextDueAt =
              typeof res.dueAt === "number" ? res.dueAt : null;
            const nextLapses =
              typeof res.lapses === "number" ? res.lapses : undefined;
            const nextLeech =
              typeof res.leech === "boolean" ? res.leech : undefined;
            const nextStabilityDays =
              typeof res.stabilityDays === "number" ||
              res.stabilityDays === null
                ? res.stabilityDays
                : undefined;
            const nextDifficulty =
              typeof res.difficulty === "number" || res.difficulty === null
                ? res.difficulty
                : undefined;
            const nextFsrsState =
              typeof res.fsrsState === "number" || res.fsrsState === null
                ? res.fsrsState
                : undefined;
            const nextRating =
              typeof res.rating === "string" ? res.rating : undefined;
            const nextIntervalDays =
              typeof res.intervalDays === "number" || res.intervalDays === null
                ? res.intervalDays
                : undefined;
            const nextGraduated =
              typeof res.graduated === "boolean" ? res.graduated : undefined;
            const nextExamClamped =
              typeof res.examClamped === "boolean"
                ? res.examClamped
                : undefined;

            setQuestionStates((prev) => {
              const cur =
                prev[questionId] ?? createEmptyQuestionState(currentItem);
              return {
                ...prev,
                [questionId]: {
                  ...cur,
                  streak: nextStreak,
                  dueAt: nextDueAt,
                  ...(nextLapses !== undefined ? { lapses: nextLapses } : {}),
                  ...(nextLeech !== undefined ? { leech: nextLeech } : {}),
                  ...(nextStabilityDays !== undefined
                    ? { fsrsStabilityDays: nextStabilityDays }
                    : {}),
                  ...(nextDifficulty !== undefined
                    ? { fsrsDifficulty: nextDifficulty }
                    : {}),
                  ...(nextFsrsState !== undefined
                    ? { fsrsState: nextFsrsState }
                    : {}),
                },
              };
            });

            setScheduleNotes((prev) => ({
              ...prev,
              [questionId]: formatHumanScheduleNote({
                streak: nextStreak,
                dueAt: nextDueAt,
                correct,
                rating: nextRating,
                intervalDays: nextIntervalDays,
                leech: nextLeech,
                lapses: nextLapses,
                examClamped: nextExamClamped,
                graduated: nextGraduated,
              }),
            }));
          },
        );
      },
      saveDraft: ({ questionId, choice, excludedKeys, payload }) => {
        setQuestionStates((prev) => {
          const cur = prev[questionId] ?? createEmptyQuestionState(currentItem);
          return {
            ...prev,
            [questionId]: {
              ...cur,
              draftChoice: choice,
              draftExcludedKeys: excludedKeys,
              draftPayload: payload ?? null,
            },
          };
        });
      },
      redoQuestions: (questionIds) => {
        setQuestionStates((prev) => {
          const next = { ...prev };
          for (const qId of questionIds) {
            const cur = next[qId];
            if (!cur) continue;
            next[qId] = {
              ...cur,
              currentChoice: null,
              currentCorrect: null,
              currentAt: null,
              draftChoice: null,
              draftExcludedKeys: [],
              draftPayload: null,
            };
          }
          return next;
        });
        void postLearning({
          action: "redo",
          courseKey: currentItem.question.courseKey,
          questionIds,
        });
      },
      setErrorTags: (questionId, tags) => {
        setQuestionStates((prev) => {
          const cur = prev[questionId] ?? createEmptyQuestionState(currentItem);
          return {
            ...prev,
            [questionId]: {
              ...cur,
              errorTags: tags,
            },
          };
        });
        void postLearning(
          {
            action: "error-tags",
            courseKey: currentItem.question.courseKey,
            questionId,
            tags,
          },
          (res) => {
            const sched =
              res.schedule &&
              typeof res.schedule === "object" &&
              !Array.isArray(res.schedule)
                ? (res.schedule as Record<string, unknown>)
                : null;
            if (!sched) return;
            const nextStreak =
              typeof sched.streak === "number" ? sched.streak : 0;
            const nextDueAt =
              typeof sched.dueAt === "number" ? sched.dueAt : null;
            const nextLapses =
              typeof sched.lapses === "number" ? sched.lapses : undefined;
            const nextLeech =
              typeof sched.leech === "boolean" ? sched.leech : undefined;
            const nextStabilityDays =
              typeof sched.stabilityDays === "number" ||
              sched.stabilityDays === null
                ? sched.stabilityDays
                : undefined;
            const nextDifficulty =
              typeof sched.difficulty === "number" || sched.difficulty === null
                ? sched.difficulty
                : undefined;
            const nextFsrsState =
              typeof sched.fsrsState === "number" || sched.fsrsState === null
                ? sched.fsrsState
                : undefined;
            const nextIntervalDays =
              typeof sched.intervalDays === "number" ||
              sched.intervalDays === null
                ? sched.intervalDays
                : undefined;
            const nextExamClamped =
              typeof sched.examClamped === "boolean"
                ? sched.examClamped
                : undefined;

            setQuestionStates((prev) => {
              const cur =
                prev[questionId] ?? createEmptyQuestionState(currentItem);
              return {
                ...prev,
                [questionId]: {
                  ...cur,
                  streak: nextStreak,
                  dueAt: nextDueAt,
                  ...(nextLapses !== undefined ? { lapses: nextLapses } : {}),
                  ...(nextLeech !== undefined ? { leech: nextLeech } : {}),
                  ...(nextStabilityDays !== undefined
                    ? { fsrsStabilityDays: nextStabilityDays }
                    : {}),
                  ...(nextDifficulty !== undefined
                    ? { fsrsDifficulty: nextDifficulty }
                    : {}),
                  ...(nextFsrsState !== undefined
                    ? { fsrsState: nextFsrsState }
                    : {}),
                },
              };
            });
            setScheduleNotes((prev) => ({
              ...prev,
              [questionId]: formatHumanScheduleNote({
                streak: nextStreak,
                dueAt: nextDueAt,
                correct: true,
                rating: "hard",
                intervalDays: nextIntervalDays,
                leech: nextLeech,
                lapses: nextLapses,
                examClamped: nextExamClamped,
              }),
            }));
          },
        );
      },
      toggleFavorite: (questionId, lessonId) => {
        setQuestionStates((prev) => {
          const cur = prev[questionId] ?? createEmptyQuestionState(currentItem);
          return {
            ...prev,
            [questionId]: {
              ...cur,
              favorite: !cur.favorite,
            },
          };
        });
        void postLearning({
          action: "favorite",
          courseKey: currentItem.question.courseKey,
          questionId,
          lessonId,
        });
      },
      noteText: currentQuestionNote,
      onSaveNote: (questionId, text, lessonId) => {
        setQuestionNotes((prev) => ({ ...prev, [questionId]: text }));
        void postLearning({
          action: "note",
          courseKey: currentItem.question.courseKey,
          targetId: questionId,
          lessonId,
          text,
        });
      },
    };
  }, [currentItem, currentQuestionNote, currentQuestionState, postLearning]);

  const retryWrongItems = () => {
    const wrong = summary.wrongItems;
    if (wrong.length === 0) return;
    const resetStates: Record<string, LearningQuestionState> = {};
    for (const item of wrong) {
      resetStates[item.question.id] = createEmptyQuestionState(item);
    }
    const budgetSec = wrong.reduce(
      (sum, item) =>
        sum +
        getModuleSpeedBudgetSec(
          courseModuleMap[item.question.courseKey] ?? "",
          activePreset,
        ),
      0,
    );
    setQueue(wrong);
    setQuestionStates(resetStates);
    setScheduleNotes({});
    setRecogResults({});
    setCursor(0);
    sessionStartedAtRef.current = Date.now();
    runRecordedRef.current = false;
    setCountdownInitialSec(Math.max(60, Math.round(budgetSec)));
    setCountdownResetKey((k) => k + 1);
  };

  const isPracticeActive = hasFetched && queue.length > 0;

  const handlePrevQuestion = useCallback(() => {
    setCursor((c) => Math.max(0, c - 1));
  }, []);

  const handleNextQuestion = useCallback(() => {
    setCursor((c) => Math.min(Math.max(0, queue.length - 1), c + 1));
  }, [queue.length]);

  useDrillShortcuts({
    enabled: isPracticeActive,
    onPrev: cursor > 0 ? handlePrevQuestion : undefined,
    onNext: cursor < queue.length - 1 ? handleNextQuestion : undefined,
  });

  const handleRedrawQueue = useCallback(() => {
    clearPracticeResume(activeResumeKey);
    setResumedNotice(false);
    void startQueue();
  }, [activeResumeKey, startQueue]);
  const activeModeLabel =
    MODE_OPTIONS.find((m) => m.mode === mode)?.label ?? mode;
  const activeScopeLabel =
    courseKey === "exam"
      ? `${homeData.activePresetShortLabel}核心课`
      : courseKey === "all"
        ? "全部行测"
        : (courseTitleMap[courseKey] ?? courseKey);
  const dueZeroHasUpcoming =
    mode === "due" &&
    homeData.totalDue === 0 &&
    homeData.totalScheduled > 0;
  const upcomingPullCount = Math.min(size, homeData.totalScheduled);

  return (
    <div className="space-y-4">
      {isPracticeActive ? (
        <div
          data-practice-compact-bar
          className="riso-card-sm flex min-h-11 flex-wrap items-center justify-between gap-2 px-3.5 py-2"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
            <Link
              href="/tutorials"
              aria-label="返回行测诊断学习台"
              title="返回行测诊断学习台"
              className="tap-expand inline-flex size-7 items-center justify-center rounded-control border border-line bg-surface text-muted hover:text-ink"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
            </Link>
            <span className="rounded-full border border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink">
              {activeModeLabel}
            </span>
            <span className="truncate font-medium text-ink">
              {activeScopeLabel}
              {chapterTitle ? ` · ${chapterTitle}` : ""}
            </span>
            <span className="font-mono text-2xs num text-muted">
              进度 {summary.answered}/{summary.total}
            </span>
            {resumedNotice ? (
              <span className="rounded-full border border-mark/40 bg-mark-soft px-2 py-0.5 text-2xs font-medium text-mark">
                已续接上次进度
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={handleRedrawQueue}
              className="tap-control inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-2xs font-medium text-muted hover:border-line-strong hover:text-ink disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <RotateCcw className="size-3" aria-hidden />
              重新抽组
            </button>
            <Link
              href="/tutorials/notebook"
              className="tap-control hidden items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-2xs font-medium text-muted hover:text-ink sm:inline-flex"
            >
              <BookMarked className="size-3 text-accent" aria-hidden />
              错题与笔记 ({homeData.totalWrongPool})
            </Link>
            <button
              type="button"
              aria-expanded={configExpanded}
              onClick={() => setConfigExpanded((v) => !v)}
              className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-3 py-1 text-2xs font-semibold text-ink hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <SlidersHorizontal className="size-3" aria-hidden />
              {configExpanded ? "收起筛选" : "切换模式 / 调整筛选"}
              {configExpanded ? (
                <ChevronUp className="size-3" aria-hidden />
              ) : (
                <ChevronDown className="size-3" aria-hidden />
              )}
            </button>
            <HotkeyHelpButton items={PRACTICE_HOTKEYS} compact />
          </div>
        </div>
      ) : (
        <PageHeader
          eyebrow={
            <Link
              href="/tutorials"
              className="tap-control inline-flex items-center gap-1 text-muted hover:text-ink"
            >
              <ArrowLeft className="size-3" aria-hidden />
              行测诊断学习台
            </Link>
          }
          title="统一刷题与复习引擎"
          description={
            <span className="num">
              全 {homeData.courses.length} 门行测通用原地刷题 · 题库共{" "}
              {homeData.totalQuestions} 题 · 今日到期 {homeData.totalDue} 题 · 近期待复习{" "}
              {homeData.totalScheduled} 题
              {homeData.totalLeeches > 0
                ? ` · 顽固错题 ${homeData.totalLeeches} 题`
                : ""}
            </span>
          }
          actions={
            <div className="flex items-center gap-2">
              <Link
                href="/tutorials/notebook"
                className="riso-pill tap-control inline-flex items-center gap-1.5 bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <BookMarked className="size-3.5 text-accent" aria-hidden />
                错题与笔记 ({homeData.totalWrongPool})
              </Link>
              <HotkeyHelpButton items={PRACTICE_HOTKEYS} />
            </div>
          }
        />
      )}

      {syncError ? (
        <div
          role="alert"
          className="rounded-control border border-negative/40 bg-negative-soft px-3.5 py-2 text-xs text-negative"
        >
          {syncError}
        </div>
      ) : null}

      {!isPracticeActive || configExpanded ? (
        <>
          <PracticeModeTabs
            mode={mode}
            homeData={homeData}
            onSelectMode={(next) => {
              setMode(next);
              setIncludeScheduled(false);
              setHasFetched(false);
              setQueue([]);
              setConfigExpanded(false);
            }}
          />

          <PracticeConfigConsole
            mode={mode}
            homeData={homeData}
            courseKey={courseKey}
            onChangeCourseKey={setCourseKey}
            activeCourseMeta={activeCourseMeta}
            chapterTitle={chapterTitle}
            onChangeChapterTitle={setChapterTitle}
            errorTag={errorTag}
            onChangeErrorTag={setErrorTag}
            size={size}
            onChangeSize={setSize}
            onlyFourOption={onlyFourOption}
            onChangeOnlyFourOption={setOnlyFourOption}
            favoritesOnly={favoritesOnly}
            onChangeFavoritesOnly={setFavoritesOnly}
            enableTimer={enableTimer}
            onChangeEnableTimer={setEnableTimer}
            loading={loading}
            hasFetched={hasFetched}
            hideStartButton={dueZeroHasUpcoming && !hasFetched}
            onStartQueue={(override) => void startQueue(override)}
          />
        </>
      ) : null}

      {loadError ? (
        <div className="rounded-card border border-negative/40 bg-negative-soft p-4 text-xs text-negative">
          组卷加载失败：{loadError}
        </div>
      ) : null}

      {!hasFetched ? (
        dueZeroHasUpcoming ? (
          <section className="riso-card-active flex flex-wrap items-center justify-between gap-4 p-5 text-today-ink">
            <div className="space-y-1">
              <p className="text-sm font-bold text-today-ink">
                今日到期复习已清零，明天/近期待复习{" "}
                <span className="font-mono num">{homeData.totalScheduled}</span> 题
              </p>
              <p className="text-xs text-today-muted">
                复习记录均保存在本机；想趁热打铁可直接把近期排期题提前拉入本组巩固。
              </p>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setIncludeScheduled(true);
                void startQueue({ mode: "due", includeScheduled: true });
              }}
              className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Play className="size-3.5" aria-hidden />
              提前巩固 {upcomingPullCount} 题
            </button>
          </section>
        ) : (
          <PracticeReadyCard mode={mode} />
        )
      ) : queue.length === 0 ? (
        <section className="riso-card-sm space-y-3 p-6 text-center">
          <p className="text-sm font-bold text-ink">
            {mode === "due" && homeData.totalScheduled > 0
              ? `今日到期复习已清零 · 明天/近期待复习 ${homeData.totalScheduled} 题`
              : "当前筛选条件下暂无符合条件的题目"}
          </p>
          <p className="text-xs text-muted">
            {mode === "due"
              ? homeData.totalScheduled > 0
                ? "可直接一键提前巩固近期排期题，或切换到「题型秒判 / 薄弱诊断」。"
                : "目前还没有排期复习题，先去做题或切换到「题型秒判 / 薄弱诊断」开始积累。"
              : mode === "error-tag"
                ? "该错因分类下还没有标记错题，先去做题或放宽筛选条件试试。"
                : "请放宽章节或「仅刷 4 选项」条件后重新抽题。"}
          </p>
          {mode === "due" && homeData.totalScheduled > 0 ? (
            <div className="pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setIncludeScheduled(true);
                  void startQueue({ mode: "due", includeScheduled: true });
                }}
                className="riso-pill tap-control inline-flex items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <Play className="size-3.5" aria-hidden />
                提前巩固 {upcomingPullCount} 题
              </button>
            </div>
          ) : null}
        </section>
      ) : (
        <div className="space-y-4">
          <div className="riso-card-sm flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {queue.map((item, idx) => {
                const isRecog = mode === "recognize";
                const done = isRecog
                  ? recogResults[item.question.id]
                  : questionStates[item.question.id]?.currentChoice != null
                    ? {
                        correct: Boolean(
                          questionStates[item.question.id]?.currentCorrect,
                        ),
                      }
                    : null;
                const active = idx === cursor;
                const isLeechDot = Boolean(
                  questionStates[item.question.id]?.leech ||
                    item.progress?.leech,
                );
                return (
                  <button
                    key={item.question.id}
                    type="button"
                    onClick={() => setCursor(idx)}
                    aria-label={
                      isLeechDot
                        ? `跳到第 ${idx + 1} 题（顽固错题）`
                        : `跳到第 ${idx + 1} 题`
                    }
                    title={isLeechDot ? "顽固错题" : undefined}
                    aria-current={active ? "step" : undefined}
                    className={cn(
                      "tap-expand relative grid size-8 place-items-center rounded-control border-[1.5px] font-mono text-2xs font-bold num transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                      active
                        ? "border-line-strong bg-riso-butter text-riso-ink shadow-control"
                        : done
                          ? done.correct
                            ? "border-line-strong bg-riso-mint text-riso-ink"
                            : "border-line-strong bg-riso-coral text-riso-ink"
                          : "border-line bg-surface-2 text-muted hover:border-line-strong hover:text-ink",
                    )}
                  >
                    {idx + 1}
                    {isLeechDot ? (
                      <span
                        aria-hidden
                        className="absolute -right-0.5 -top-0.5 size-2 rounded-full border border-line-strong bg-negative"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 font-mono text-xs num text-muted">
              <span>
                已答 {summary.answered}/{summary.total}（候选池 {poolTotal} 题）
              </span>
              {enableTimer ? (
                <PracticeCountdownBadge
                  initialSeconds={countdownInitialSec}
                  running={enableTimer && hasFetched && queue.length > 0}
                  resetKey={countdownResetKey}
                />
              ) : null}
            </div>
          </div>

          {isCompleted ? (
            <PracticeSummaryPanel
              total={summary.total}
              correct={summary.correct}
              wrongCount={summary.wrongItems.length}
              mode={mode}
              onRetryWrong={retryWrongItems}
              onStartNext={() => void startQueue()}
            />
          ) : null}

          {currentItem ? (() => {
            const isCurrentAnswered =
              mode === "recognize"
                ? Boolean(recogResults[currentItem.question.id])
                : questionStates[currentItem.question.id]?.currentChoice != null;
            return (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span className="min-w-0">
                  所属：
                  {courseTitleMap[currentItem.question.courseKey] ??
                    currentItem.question.courseKey}
                  {isCurrentAnswered ? (
                    <>
                      {" "}· {currentItem.lessonTitle}
                      {currentItem.maxGapPt > 0 ? (
                        <span className="ml-2 font-mono text-negative num">
                          (粉笔缺口 -{currentItem.maxGapPt.toFixed(1)}pt)
                        </span>
                      ) : null}
                    </>
                  ) : (
                    <span className="ml-1.5 text-subtle">
                      · 课节与考点已隐去（作答后揭晓）
                    </span>
                  )}
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={cursor === 0}
                    onClick={() => setCursor((c) => Math.max(0, c - 1))}
                    className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-3 py-1 text-xs font-medium text-ink disabled:opacity-40"
                  >
                    <ArrowLeft className="size-3.5" aria-hidden />
                    上一题
                  </button>
                  <button
                    type="button"
                    disabled={cursor >= queue.length - 1}
                    onClick={() =>
                      setCursor((c) => Math.min(queue.length - 1, c + 1))
                    }
                    className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-butter px-3 py-1 text-xs font-bold text-riso-ink hover:bg-riso-coral disabled:opacity-40"
                  >
                    下一题
                    <ArrowRight className="size-3.5" aria-hidden />
                  </button>
                </div>
              </div>

              {mode !== "recognize" &&
              (currentQuestionState?.leech || currentItem.progress?.leech) ? (
                (() => {
                  const leechLapses =
                    currentQuestionState?.lapses ??
                    currentItem.progress?.lapses ??
                    0;
                  if (!isCurrentAnswered) {
                    return (
                      <div className="inline-flex items-center gap-1.5 rounded-control border border-negative/40 bg-negative-soft px-2.5 py-1 text-2xs font-semibold text-negative num">
                        <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
                        顽固错题 · 累计错 {leechLapses} 次
                      </div>
                    );
                  }
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-negative/40 bg-negative-soft px-3.5 py-2.5 text-xs text-negative">
                      <span className="inline-flex items-center gap-1.5 font-medium num">
                        <AlertTriangle className="size-4 shrink-0" aria-hidden />
                        顽固错题预警（累计错 {leechLapses} 次）：建议回原课重学方法，避免盲刷固化误区
                      </span>
                      <Link
                        href={`/tutorials/${currentItem.question.courseKey}/${currentItem.question.lessonId}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-control border border-negative/50 bg-surface px-2.5 py-1 text-xs font-semibold text-negative hover:bg-surface-2"
                      >
                        回原课重学方法 · {currentItem.lessonTitle}
                        <ArrowRight className="size-3" aria-hidden />
                      </Link>
                    </div>
                  );
                })()
              ) : null}

              {mode === "recognize" ? (
                <RecognitionDrillCard
                  item={currentItem}
                  courseTitle={
                    courseTitleMap[currentItem.question.courseKey] ??
                    currentItem.question.courseKey
                  }
                  indexLabel={`秒判 ${cursor + 1}/${queue.length}`}
                  answered={recogResults[currentItem.question.id] ?? null}
                  onSelectCategory={(chosenKey, correct, durationMs) => {
                    setRecogResults((prev) => ({
                      ...prev,
                      [currentItem.question.id]: {
                        chosenKey,
                        correct,
                        durationMs,
                      },
                    }));
                    void postLearning({
                      action: "recognition-attempt",
                      courseKey: currentItem.question.courseKey,
                      questionId: currentItem.question.id,
                      lessonId: currentItem.question.lessonId,
                      choice: chosenKey,
                      correct,
                      durationMs,
                    });
                  }}
                  onNext={() =>
                    setCursor((c) => Math.min(queue.length - 1, c + 1))
                  }
                />
              ) : (
                <PracticeQuestionView
                  question={currentItem.question}
                  indexLabel={`练习 ${cursor + 1}/${queue.length}`}
                  courseKey={currentItem.question.courseKey}
                  attemptSource="practice"
                  sessionAdapter={currentSessionAdapter}
                  lessonHref={`/tutorials/${currentItem.question.courseKey}/${currentItem.question.lessonId}`}
                  lessonLabel={currentItem.lessonTitle}
                  scheduleFeedback={
                    scheduleNotes[currentItem.question.id] ?? null
                  }
                  hideDefaultErrorTagLink={mode === "error-tag"}
                  hideSourceBeforeSubmit
                  globalShortcuts
                  showScratchpad={true}
                  onNextQuestion={
                    cursor < queue.length - 1 ? handleNextQuestion : undefined
                  }
                />
              )}
            </div>
            );
          })() : null}
        </div>
      )}

      <PracticeRecentRuns
        recentRuns={recentRuns}
        courseTitleMap={courseTitleMap}
      />
    </div>
  );
}
