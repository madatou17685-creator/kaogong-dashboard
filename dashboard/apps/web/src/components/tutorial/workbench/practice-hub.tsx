"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  CheckCircle2,
  Clock,
  Filter,
  Flame,
  History,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Zap,
} from "lucide-react";
import type {
  AttemptSource,
  LearningDrillRunRecord,
  LearningErrorTag,
  LearningQuestionState,
} from "@kg/db";
import {
  getExamPreset,
  getModuleSpeedBudgetSec,
} from "@kg/db/exam-presets";
import {
  PracticeQuestionView,
  type PracticeQuestionSessionAdapter,
} from "@/components/tutorial/workbench/practice-question-view";
import { RecognitionDrillCard } from "@/components/tutorial/workbench/recognition-drill-card";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import type {
  PracticeExamScope,
  PracticeMode,
  PracticeQueueItem,
} from "@/lib/practice-engine";
import type { PracticeHomeData } from "@/lib/queries/tutorial-practice";
import { TUTORIAL_ERROR_TAGS } from "@/lib/tutorial-learning";

import { PageHeader } from "@/components/ui/page-header";

const MODE_OPTIONS: Array<{
  mode: PracticeMode;
  label: string;
  desc: string;
  icon: typeof RotateCcw;
}> = [
  {
    mode: "due",
    label: "到期复习",
    desc: "原地盲测今日到期题；答对按 3/7/14 天推进，答错继续留队",
    icon: Flame,
  },
  {
    mode: "recognize",
    label: "题型秒判",
    desc: "隐去选项，15 秒内锁定全行测互斥解题模型，专治考场想不到方法",
    icon: Zap,
  },
  {
    mode: "weak",
    label: "薄弱诊断",
    desc: "联动粉笔报告 ROI 缺口，优先抽取最高失分率考点对症组卷",
    icon: Target,
  },
  {
    mode: "timed",
    label: "专项小测",
    desc: "自选课程/章节/题量/仅 4 选项与计时节拍，考场真实手感连刷",
    icon: Clock,
  },
  {
    mode: "error-tag",
    label: "错因清零",
    desc: "按「审题/计算/方法不熟/不会/粗心」定向回炉清零",
    icon: Filter,
  },
];

function createEmptyQuestionState(
  item: PracticeQueueItem,
): LearningQuestionState {
  const p = item.progress;
  return {
    courseKey: item.question.courseKey,
    questionId: item.question.id,
    lessonId: item.question.lessonId,
    // 统一刷题台一律开启盲测待作答态，防止历史选项剧透
    currentChoice: null,
    currentCorrect: null,
    currentAt: null,
    draftChoice: null,
    draftExcludedKeys: [],
    draftPayload: null,
    favorite: p?.favorite ?? false,
    errorTags: (p?.errorTags ?? []) as LearningErrorTag[],
    dueAt: p?.dueAt ?? null,
    streak: p?.streak ?? 0,
    firstAttemptUntraceable: false,
    attemptCount: p?.attemptCount ?? 0,
    firstAttemptCorrect: p?.firstAttemptCorrect ?? null,
    latestAttemptCorrect: p?.latestAttemptCorrect ?? null,
    latestAttemptAt: p?.latestAttemptAt ?? null,
  };
}

function formatScheduleText(
  streak: number,
  dueAt: number | null,
  correct: boolean,
): string {
  if (!correct) {
    return "答错已加入明日复习队列（24 小时后到期，streak 清零）";
  }
  if (dueAt !== null) {
    const days = Math.max(
      1,
      Math.round((dueAt - Date.now()) / (24 * 60 * 60 * 1000)),
    );
    return `答对（连续第 ${Math.max(1, streak)} 次）· 下次复习：${days} 天后`;
  }
  if (streak > 0) {
    return "复习连续达标，已从复习队列毕业";
  }
  return "首答掌握，不重复排期";
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function PracticeCountdownBadge({
  initialSeconds,
  running,
  resetKey,
}: {
  initialSeconds: number;
  running: boolean;
  resetKey: number;
}) {
  const [countdownSec, setCountdownSec] = useState(initialSeconds);

  useEffect(() => {
    setCountdownSec(initialSeconds);
  }, [initialSeconds, resetKey]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setCountdownSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, resetKey]);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-control border px-2 py-0.5",
        countdownSec <= 60
          ? "border-negative/40 bg-negative-soft text-negative"
          : "border-line bg-surface-2 text-ink",
      )}
    >
      <Clock className="size-3" aria-hidden />
      {formatSeconds(countdownSec)}
    </span>
  );
}

export function PracticeHub({
  homeData,
  initialMode,
  initialCourse,
  initialErrorTag,
  initialFavoritesOnly,
  initialExamScope = "all",
  initialExamTag = null,
  initialExamYear = null,
  autoStart,
}: {
  homeData: PracticeHomeData;
  initialMode: PracticeMode;
  initialCourse: string;
  initialErrorTag: string | null;
  initialFavoritesOnly: boolean;
  initialExamScope?: PracticeExamScope;
  initialExamTag?: string | null;
  initialExamYear?: number | null;
  autoStart: boolean;
}) {
  const [mode, setMode] = useState<PracticeMode>(initialMode);
  const [courseKey, setCourseKey] = useState<string>(initialCourse);
  const [chapterTitle, setChapterTitle] = useState<string>("");
  const [errorTag, setErrorTag] = useState<string>(initialErrorTag ?? "");
  const [examScope, setExamScope] = useState<PracticeExamScope>(initialExamScope);
  const [examTag, setExamTag] = useState<string | null>(initialExamTag);
  const [examYear, setExamYear] = useState<number | null>(initialExamYear);
  const [size, setSize] = useState<number>(initialExamYear ? 20 : 10);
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
  const [cursor, setCursor] = useState<number>(0);

  // 本地跨课作答快照与计时状态
  const [questionStates, setQuestionStates] = useState<
    Record<string, LearningQuestionState>
  >({});
  const [questionNotes, setQuestionNotes] = useState<Record<string, string>>({});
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

  const sessionStartedAtRef = useRef<number>(Date.now());
  const sessionRunMetaRef = useRef<{ courseKey: string; mode: PracticeMode }>({
    courseKey: initialCourse,
    mode: initialMode,
  });
  const runRecordedRef = useRef<boolean>(false);
  const [countdownInitialSec, setCountdownInitialSec] = useState<number>(0);
  const [countdownResetKey, setCountdownResetKey] = useState<number>(0);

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
      Object.fromEntries(homeData.courses.map((c) => [c.courseKey, c.moduleName])),
    [homeData.courses],
  );

  const activeCourseMeta = useMemo(
    () => homeData.courses.find((c) => c.courseKey === courseKey) ?? null,
    [courseKey, homeData.courses],
  );

  const availableExamTags = useMemo(() => {
    if (activeCourseMeta) {
      return activeCourseMeta.examTags ?? [];
    }
    const map = new Map<
      string,
      { tag: string; label: string; questionCount: number; years: Set<number> }
    >();
    for (const c of homeData.courses) {
      for (const et of c.examTags ?? []) {
        const cur = map.get(et.tag) ?? {
          tag: et.tag,
          label: et.label,
          questionCount: 0,
          years: new Set<number>(),
        };
        cur.questionCount += et.questionCount;
        for (const y of et.years) cur.years.add(y);
        map.set(et.tag, cur);
      }
    }
    return [...map.values()].map((entry) => ({
      tag: entry.tag,
      label: entry.label,
      questionCount: entry.questionCount,
      years: [...entry.years].sort((a, b) => b - a),
    }));
  }, [activeCourseMeta, homeData.courses]);

  const primaryExamTagMeta = useMemo(
    () =>
      (examTag ? availableExamTags.find((t) => t.tag === examTag) : null) ??
      availableExamTags[0] ??
      null,
    [availableExamTags, examTag],
  );

  // 切换课程时清除不匹配章节
  const prevCourseKeyRef = useRef<string>(courseKey);
  useEffect(() => {
    if (prevCourseKeyRef.current !== courseKey) {
      prevCourseKeyRef.current = courseKey;
      setChapterTitle("");
    }
  }, [courseKey]);

  // 校正可用真题专题标签（不清理用户选中的章节）
  useEffect(() => {
    if (availableExamTags.length === 0) {
      setExamScope("all");
      setExamTag(null);
      setExamYear(null);
    } else if (!examTag || !availableExamTags.some((t) => t.tag === examTag)) {
      setExamTag(availableExamTags[0]!.tag);
    }
  }, [availableExamTags, examTag]);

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
          `写入学习库失败（${err instanceof Error ? err.message : "网络错误"}）`,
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
      examScope?: PracticeExamScope;
      examTag?: string | null;
      examYear?: number | null;
      keypointPath?: string | null;
      size?: number;
      onlyIds?: string[];
      seed?: number;
    }) => {
      const targetMode = override?.mode ?? mode;
      const targetCourse = override?.courseKey ?? courseKey;
      const targetTag = override?.errorTag ?? errorTag;
      const targetExamScope = override?.examScope ?? examScope;
      const targetExamTag =
        override?.examTag !== undefined
          ? override.examTag
          : (examTag ?? primaryExamTagMeta?.tag ?? null);
      const targetExamYear =
        override?.examYear !== undefined ? override.examYear : examYear;
      const targetKeypointPath = override?.keypointPath ?? null;
      const targetSize = override?.size ?? size;

      setLoading(true);
      setLoadError(null);
      try {
        const params = new URLSearchParams();
        params.set("mode", targetMode);
        params.set("course", targetCourse);
        params.set("size", String(targetSize));
        if (chapterTitle && targetCourse !== "all") {
          params.set("chapter", chapterTitle);
        }
        if (targetTag) params.set("errorTag", targetTag);
        if (onlyFourOption) params.set("onlyFourOption", "1");
        if (includeScheduled) params.set("includeScheduled", "1");
        if (favoritesOnly) params.set("favoritesOnly", "1");
        if (targetExamScope !== "all" && targetExamTag) {
          params.set("examScope", targetExamScope);
          params.set("examTag", targetExamTag);
        }
        if (targetExamScope === "only" && targetExamYear !== null) {
          params.set("examYear", String(targetExamYear));
        }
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
        sessionStartedAtRef.current = Date.now();
        runRecordedRef.current = false;
        setCountdownInitialSec(Math.max(60, Math.round(budgetSec)));
        setCountdownResetKey((k) => k + 1);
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
      examScope,
      examTag,
      examYear,
      favoritesOnly,
      includeScheduled,
      mode,
      onlyFourOption,
      primaryExamTagMeta?.tag,
      size,
    ],
  );

  // 首屏若从外部直接带着特定任务参数进来，自动加载第一批队列
  useEffect(() => {
    if (autoStart) {
      void startQueue();
    }
    // 仅在首次挂载按 URL 初始参数启动一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentItem = queue[cursor] ?? null;

  // 统计当前刷题队列完成情况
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

  // 全部做完自动记录一次 drill_run 到 learning.db（使用开练时锁定的课程与模式，避免中途拨筛选条件污染记录）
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

  // 构造传入 PracticeQuestionView 的稳定跨课适配器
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
            const nextStreak =
              typeof res.streak === "number" ? res.streak : 0;
            const nextDueAt =
              typeof res.dueAt === "number" ? res.dueAt : null;
            setScheduleNotes((prev) => ({
              ...prev,
              [questionId]: formatScheduleText(nextStreak, nextDueAt, correct),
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
        void postLearning({
          action: "error-tags",
          courseKey: currentItem.question.courseKey,
          questionId,
          tags,
        });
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

  // 回炉重刷本次做错题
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

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Link
            href="/tutorials"
            className="inline-flex items-center gap-1 text-muted hover:text-ink"
          >
            <ArrowLeft className="size-3" aria-hidden />
            行测诊断学习台
          </Link>
        }
        title="统一刷题与复习引擎"
        description={
          <span className="num">
            全 {homeData.courses.length} 门行测通用原地刷题 · 题库共 {homeData.totalQuestions} 题 · 今日到期{" "}
            {homeData.totalDue} 题 · 已排期 {homeData.totalScheduled} 题
          </span>
        }
        actions={
          <Link
            href="/tutorials/notebook"
            className="tap-control inline-flex items-center gap-1.5 rounded-control border border-line bg-surface px-3 py-1.5 text-xs text-ink transition-colors hover:border-line-strong hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <BookMarked className="size-3.5 text-accent" aria-hidden />
            个人讲义夹 ({homeData.totalWrongPool})
          </Link>
        }
      />

      {syncError ? (
        <div
          role="alert"
          className="rounded-control border border-negative/40 bg-negative-soft px-3.5 py-2 text-xs text-negative"
        >
          {syncError}
        </div>
      ) : null}

      {/* ── 模式切换栏（5 种考场训练模态）──────────────────────────────────── */}
      <div
        role="tablist"
        aria-label="刷题模式"
        className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5"
      >
        {MODE_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const active = mode === opt.mode;
          const badge =
            opt.mode === "due" && homeData.totalDue > 0
              ? homeData.totalDue
              : opt.mode === "error-tag" && homeData.totalWrongPool > 0
                ? homeData.totalWrongPool
                : null;
          return (
            <button
              key={opt.mode}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setMode(opt.mode);
                setHasFetched(false);
                setQueue([]);
              }}
              className={cn(
                "riso-card-sm flex flex-col items-start justify-between p-3.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                active
                  ? "bg-riso-butter/45 text-ink"
                  : "bg-surface text-muted hover:bg-surface-2 hover:text-ink",
              )}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ink">
                  <Icon
                    className={cn(
                      "size-4",
                      active ? "text-mark" : "text-accent",
                    )}
                    aria-hidden
                  />
                  {opt.label}
                </span>
                {badge !== null ? (
                  <span className="rounded-[4px] bg-mark px-1.5 py-0.5 font-mono text-2xs num text-mark-ink">
                    {badge}
                  </span>
                ) : null}
              </div>
              <p className="mt-1.5 text-xs leading-5 text-subtle">{opt.desc}</p>
            </button>
          );
        })}
      </div>

      {/* ── 组卷控制台 ─────────────────────────────────────────────────── */}
      <section className="rounded-card border border-line bg-surface p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-2xs text-subtle">课程范围</span>
            <select
              value={courseKey}
              onChange={(e) => setCourseKey(e.target.value)}
              className="h-9 rounded-control border border-line bg-surface-2 px-2.5 text-xs text-ink"
            >
              <option value="all">全部 {homeData.courses.length} 门行测 ({homeData.totalQuestions} 题)</option>
              {homeData.courses.map((c) => (
                <option key={c.courseKey} value={c.courseKey}>
                  {c.title} ({c.questionCount} 题
                  {mode === "due" && c.dueCount > 0 ? ` · 到期 ${c.dueCount}` : ""})
                </option>
              ))}
            </select>
          </label>

          {activeCourseMeta && activeCourseMeta.chapters.length > 0 ? (
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-2xs text-subtle">章节限定</span>
              <select
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
                className="h-9 max-w-[240px] rounded-control border border-line bg-surface-2 px-2.5 text-xs text-ink"
              >
                <option value="">全课程章节均衡抽题</option>
                {activeCourseMeta.chapters.map((ch) => (
                  <option key={ch.title} value={ch.title}>
                    {ch.title} ({ch.questionCount} 题)
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {mode === "error-tag" ? (
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-2xs text-subtle">错因筛选</span>
              <select
                value={errorTag}
                onChange={(e) => setErrorTag(e.target.value)}
                className="h-9 rounded-control border border-line bg-surface-2 px-2.5 text-xs text-ink"
              >
                <option value="">
                  全部错题与待清错因 ({homeData.totalWrongPool})
                </option>
                {TUTORIAL_ERROR_TAGS.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag} ({homeData.errorTagCounts[tag] ?? 0} 题)
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className="flex flex-col gap-1 text-xs">
            <span className="text-2xs text-subtle">本组题量</span>
            <select
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
              className="h-9 rounded-control border border-line bg-surface-2 px-2.5 font-mono text-xs num text-ink"
            >
              {[5, 10, 15, 20, 30].map((n) => (
                <option key={n} value={n}>
                  {n} 题
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-wrap items-center gap-3 pb-1 text-xs text-muted">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={onlyFourOption}
                onChange={(e) => setOnlyFourOption(e.target.checked)}
                className="accent-accent"
              />
              仅刷 4 选项公考题
            </label>

            {mode === "due" ? (
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={includeScheduled}
                  onChange={(e) => setIncludeScheduled(e.target.checked)}
                  className="accent-accent"
                />
                含未到期已排期题 ({homeData.totalScheduled})
              </label>
            ) : null}

            {mode === "timed" ? (
              <>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={favoritesOnly}
                    onChange={(e) => setFavoritesOnly(e.target.checked)}
                    className="accent-accent"
                  />
                  仅收藏 ({homeData.totalFavorites})
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={enableTimer}
                    onChange={(e) => setEnableTimer(e.target.checked)}
                    className="accent-accent"
                  />
                  考场倒计时
                </label>
              </>
            ) : null}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void startQueue()}
            className="tap-control ml-auto inline-flex items-center gap-1.5 rounded-control bg-accent px-4 py-2 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-strong disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Play className="size-3.5" aria-hidden />
            {loading
              ? "正在组卷..."
              : hasFetched
                ? "重新抽题组卷"
                : "开始本组练习"}
          </button>
        </div>

        {/* 若存在专题真题标签，展示三态筛选与年份套卷快捷条 */}
        {primaryExamTagMeta ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-2xs text-subtle">专题范围：</span>
              {(
                [
                  ["all", `全部（原课+${primaryExamTagMeta.label}）`],
                  [
                    "only",
                    `仅${primaryExamTagMeta.label} (${primaryExamTagMeta.questionCount}题)`,
                  ],
                  ["exclude", `仅原课（不含${primaryExamTagMeta.label}）`],
                ] as const
              ).map(([scopeId, label]) => (
                <button
                  key={scopeId}
                  type="button"
                  aria-pressed={examScope === scopeId}
                  onClick={() => {
                    setExamScope(scopeId);
                    setExamTag(primaryExamTagMeta.tag);
                    if (scopeId !== "only") setExamYear(null);
                  }}
                  className={cn(
                    "rounded-control border px-2.5 py-1 text-2xs transition-colors",
                    examScope === scopeId
                      ? "border-mark bg-mark-soft font-medium text-ink"
                      : "border-line bg-surface-2 text-muted hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {examScope === "only" && primaryExamTagMeta.years.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-2xs text-subtle">年份套卷：</span>
                <button
                  type="button"
                  aria-pressed={examYear === null}
                  onClick={() => setExamYear(null)}
                  className={cn(
                    "rounded-control border px-2 py-0.5 text-2xs transition-colors",
                    examYear === null
                      ? "border-accent bg-accent-soft font-medium text-accent"
                      : "border-line bg-surface-2 text-muted hover:text-ink",
                  )}
                >
                  全部年份
                </button>
                {primaryExamTagMeta.years.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    aria-pressed={examYear === yr}
                    onClick={() => {
                      setExamYear(yr);
                      if (size < 20) setSize(20);
                    }}
                    className={cn(
                      "rounded-control border px-2 py-0.5 font-mono text-2xs num transition-colors",
                      examYear === yr
                        ? "border-accent bg-accent-soft font-medium text-accent"
                        : "border-line bg-surface-2 text-muted hover:text-ink",
                    )}
                  >
                    {yr}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* 若在薄弱诊断模式，展示来自 fenbi.db 的最高缺口考点直通 */}
        {mode === "weak" && homeData.weakTargets.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-2xs">
            <span className="text-subtle">粉笔高 ROI 缺口参考：</span>
            {homeData.weakTargets.slice(0, 4).map((t) => (
              <button
                key={`${t.courseKey}/${t.lessonId}`}
                type="button"
                onClick={() => {
                  setCourseKey(t.courseKey);
                  void startQueue({
                    mode: "weak",
                    courseKey: t.courseKey,
                    keypointPath: t.keypointPath,
                  });
                }}
                className="inline-flex items-center gap-1 rounded-control border border-line bg-surface-2 px-2 py-0.5 text-ink hover:border-accent/50 hover:text-accent"
              >
                <span>{t.courseTitle} · {t.title}</span>
                <span className="font-mono num text-negative">
                  -{t.gapPt.toFixed(1)}pt
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </section>

      {loadError ? (
        <div className="rounded-card border border-negative/40 bg-negative-soft p-4 text-xs text-negative">
          组卷加载失败：{loadError}
        </div>
      ) : null}

      {/* ── 主训练舞台 ─────────────────────────────────────────────────── */}
      {!hasFetched ? (
        <section className="rounded-card border border-line bg-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-accent">
                <Sparkles className="size-3.5" aria-hidden />
                按需组卷已就绪（{MODE_OPTIONS.find((m) => m.mode === mode)?.label}）
              </p>
              <h2 className="font-display text-lg text-ink">
                选好上方条件后点击「开始本组练习」
              </h2>
              <p className="text-xs text-muted">
                每次仅拉取当前一组题包，保持首屏轻快；所有提交与错因直接落入本机{" "}
                <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-2xs">
                  learning.db
                </code>
                。
              </p>
            </div>
            <button
              type="button"
              onClick={() => void startQueue()}
              className="tap-control inline-flex items-center gap-1.5 rounded-control bg-mark px-4 py-2 text-xs font-medium text-mark-ink transition-opacity hover:opacity-90"
            >
              立即抽题开练
              <ArrowRight className="size-3.5" aria-hidden />
            </button>
          </div>
        </section>
      ) : queue.length === 0 ? (
        <section className="rounded-card border border-line bg-surface p-6 text-center">
          <p className="text-sm font-medium text-ink">
            当前筛选条件下暂无符合条件的题目
          </p>
          <p className="mt-1 text-xs text-muted">
            {mode === "due"
              ? "今日到期复习已清零！可勾选「含未到期已排期题」提前巩固，或切换到「题型秒判 / 薄弱诊断」。"
              : mode === "error-tag"
                ? "该错因分类下还没有标记错题，先去做题或放宽筛选条件试试。"
                : "请放宽章节或「仅刷 4 选项」条件后重新抽题。"}
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {/* 队列进度与答题卡条 */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-3">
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
                return (
                  <button
                    key={item.question.id}
                    type="button"
                    onClick={() => setCursor(idx)}
                    aria-label={`跳到第 ${idx + 1} 题`}
                    className={cn(
                      "grid size-7 place-items-center rounded-[4px] border font-mono text-2xs num transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                      active
                        ? "border-mark bg-mark font-semibold text-mark-ink"
                        : done
                          ? done.correct
                            ? "border-positive/40 bg-positive-soft text-positive"
                            : "border-negative/40 bg-negative-soft text-negative"
                          : "border-line bg-surface-2 text-muted hover:text-ink",
                    )}
                  >
                    {idx + 1}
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

          {/* 组末结算卡（全做完后出现） */}
          {isCompleted ? (
            <section
              data-practice-summary
              className="rounded-card border border-positive/40 bg-positive-soft/40 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2
                    className="size-5 text-positive"
                    aria-hidden
                  />
                  <div>
                    <p className="text-sm font-medium text-ink">
                      本组 {summary.total} 题已完成 · 命中 {summary.correct}/
                      {summary.total}（
                      {Math.round((summary.correct / summary.total) * 100)}%）
                    </p>
                    <p className="text-2xs text-muted">
                      {mode === "recognize"
                        ? "识别训练记录已保存；点错模型建议回原课重读「30 秒识别卡」。"
                        : "作答与 3/7/14 天复习排期已实时写入 learning.db。"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {summary.wrongItems.length > 0 ? (
                    <button
                      type="button"
                      onClick={retryWrongItems}
                      className="tap-control inline-flex items-center gap-1 rounded-control border border-negative/40 bg-surface px-3 py-1.5 text-xs font-medium text-negative hover:bg-negative-soft"
                    >
                      <RotateCcw className="size-3.5" aria-hidden />
                      回炉重刷错题 ({summary.wrongItems.length})
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void startQueue()}
                    className="tap-control inline-flex items-center gap-1 rounded-control bg-accent px-3 py-1.5 text-xs font-medium text-accent-ink hover:bg-accent-strong"
                  >
                    再来一组新题 →
                  </button>
                </div>
              </div>
            </section>
          ) : null}

          {/* 当前题目卡片 */}
          {currentItem ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-muted">
                <span>
                  所属：{courseTitleMap[currentItem.question.courseKey] ?? currentItem.question.courseKey}{" "}
                  · {currentItem.lessonTitle}
                  {currentItem.maxGapPt > 0 ? (
                    <span className="ml-2 font-mono text-negative num">
                      (粉笔缺口 -{currentItem.maxGapPt.toFixed(1)}pt)
                    </span>
                  ) : null}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={cursor === 0}
                    onClick={() => setCursor((c) => Math.max(0, c - 1))}
                    className="tap-control inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-xs text-ink disabled:opacity-40"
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
                    className="tap-control inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-xs text-ink disabled:opacity-40"
                  >
                    下一题
                    <ArrowRight className="size-3.5" aria-hidden />
                  </button>
                </div>
              </div>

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
                  globalShortcuts
                  showScratchpad={true}
                />
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* ── 最近刷题记录（来自 learning.db drill_runs）────────────────────── */}
      {recentRuns.length > 0 ? (
        <section className="rounded-card border border-line bg-surface p-4">
          <h2 className="flex items-center gap-1.5 text-xs font-medium text-subtle">
            <History className="size-3.5" aria-hidden />
            最近刷题记录（learning.db）
          </h2>
          <ul className="mt-3 divide-y divide-line text-xs">
            {recentRuns.slice(0, 6).map((run) => {
              const acc =
                run.size > 0 ? Math.round((run.correct / run.size) * 100) : 0;
              return (
                <li
                  key={run.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded-[4px] border border-line bg-surface-2 px-1.5 py-0.5 text-2xs text-muted">
                      {run.courseKey === "all"
                        ? "全站"
                        : (courseTitleMap[run.courseKey] ?? run.courseKey)}
                    </span>
                    <span className="font-medium text-ink">
                      {MODE_OPTIONS.find(
                        (m) => m.mode === run.kind.replace("practice:", ""),
                      )?.label ?? run.kind.replace("practice:", "")}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-2xs num text-muted">
                    <span>
                      {run.correct}/{run.size}（{acc}%）
                    </span>
                    <span>{(run.durationMs / 1000).toFixed(0)}s</span>
                    <span className="text-subtle">
                      {formatDateTime(run.at)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
