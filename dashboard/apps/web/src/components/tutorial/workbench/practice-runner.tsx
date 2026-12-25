"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Filter,
  LayoutList,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import { XINGCE_DOWNGRADE_ERROR_TAGS } from "@kg/db/fsrs";
import type {
  PracticeGroupIR,
  PracticeQuestionIR,
} from "@kg/tutorial/ir-types";
import { DataTable } from "@/components/tutorial/blocks/data-table";
import { Figure } from "@/components/tutorial/figure";
import {
  HintHighlightProvider,
  HighlightedParagraph,
  HighlightedRichText,
} from "@/components/tutorial/hint-highlight-context";
import { MaterialSetRunner } from "@/components/tutorial/workbench/material-set-runner";
import { PracticeQuestionView } from "@/components/tutorial/workbench/practice-question-view";
import { useLearningSession } from "@/components/tutorial/workbench/use-learning-session";
import { cn } from "@/lib/cn";

type RunnerLayout = "focus" | "list";

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function PracticeRunner({
  courseKey,
  lessonId,
  basePath,
  questions,
  groups,
  hasFiveOptionExt,
  targetQuestionId,
  nextLesson,
  onOpenSourcePage,
  onBackToMethods,
  onCompletionEvaluated,
}: {
  courseKey: string;
  lessonId: string;
  basePath: string;
  questions: PracticeQuestionIR[];
  groups: PracticeGroupIR[];
  hasFiveOptionExt: boolean;
  targetQuestionId?: string | null;
  nextLesson?: { lessonId: string; title: string } | null;
  onOpenSourcePage?: (pageNumber: number) => void;
  onBackToMethods?: () => void;
  onCompletionEvaluated?: (accuracyPct: number) => void;
}) {
  const { snapshot, redoQuestions, setLessonStatus } = useLearningSession();

  const [activeGroupId, setActiveGroupId] = useState<string>(
    groups[0]?.id ?? "core",
  );
  const [fourOptionOnly, setFourOptionOnly] = useState(false);
  const [layout, setLayout] = useState<RunnerLayout>("focus");
  const [listClockSeq, setListClockSeq] = useState(0);
  const [listMaterialOpen, setListMaterialOpen] = useState(true);
  const [cursor, setCursor] = useState(0);
  const [skippedIds, setSkippedIds] = useState<Set<string>>(() => new Set());
  const [setTimers, setSetTimers] = useState<
    Record<string, { elapsedSeconds: number; paused: boolean }>
  >({});
  const [questionDurationsMs, setQuestionDurationsMs] = useState<
    Record<string, number>
  >({});

  const recordQuestionDuration = useCallback(
    (questionId: string, _correct: boolean, durationMs?: number) => {
      if (typeof durationMs === "number" && Number.isFinite(durationMs) && durationMs >= 0) {
        // 保留首答真实耗时，防止当场 1s 重做覆写汇总用时
        setQuestionDurationsMs((prev) =>
          prev[questionId] !== undefined ? prev : { ...prev, [questionId]: durationMs },
        );
      }
      setListClockSeq((n) => n + 1);
      if ((snapshot.lessons[lessonId]?.status ?? "unstarted") === "unstarted") {
        setLessonStatus(lessonId, "methods_read", 100);
      }
    },
    [lessonId, setLessonStatus, snapshot.lessons],
  );

  const syncKey = `${lessonId}:${targetQuestionId ?? ""}:${groups.map((g) => g.id).join(",")}`;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
  if (prevSyncKey !== syncKey) {
    setPrevSyncKey(syncKey);
    if (!targetQuestionId) {
      setActiveGroupId(groups[0]?.id ?? "core");
      setCursor(0);
    } else {
      const matchedGroup =
        groups.find((g) => g.questionIds.includes(targetQuestionId)) ?? groups[0];
      const qObj = questions.find((q) => q.id === targetQuestionId);
      if (qObj && (qObj.sourceTier === "gmat-ext" || qObj.isFiveOption)) {
        setFourOptionOnly(false);
      }
      if (matchedGroup) {
        setActiveGroupId(matchedGroup.id);
        const idx = matchedGroup.questionIds.indexOf(targetQuestionId);
        setCursor(idx >= 0 ? idx : 0);
      }
    }
  }

  const questionMap = useMemo(
    () => new Map(questions.map((q) => [q.id, q])),
    [questions],
  );

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === activeGroupId) ?? groups[0] ?? null,
    [activeGroupId, groups],
  );

  const rawGroupQuestions = useMemo(
    () =>
      activeGroup
        ? activeGroup.questionIds
            .map((id) => questionMap.get(id))
            .filter((q): q is PracticeQuestionIR => q !== undefined)
        : questions,
    [activeGroup, questionMap, questions],
  );

  const visibleQuestions = useMemo(() => {
    if (!fourOptionOnly) return rawGroupQuestions;
    return rawGroupQuestions.filter(
      (q) => q.sourceTier !== "gmat-ext" && !q.isFiveOption,
    );
  }, [fourOptionOnly, rawGroupQuestions]);

  const hiddenFiveOptionCount = rawGroupQuestions.length - visibleQuestions.length;
  const activeMaterialGroup =
    Boolean(activeGroup?.materialGroupId) &&
    visibleQuestions.length > 0 &&
    visibleQuestions[0]?.materialGroup
      ? visibleQuestions[0].materialGroup
      : null;

  const activeMaterialId = activeMaterialGroup?.id ?? null;
  const activeMaterialTargetSec = activeMaterialGroup
    ? (activeMaterialGroup.targetSeconds ??
      (visibleQuestions.length >= 5 ? 420 : visibleQuestions.length * 90))
    : 0;
  const activeMaterialAllAnswered =
    activeMaterialId !== null &&
    visibleQuestions.length > 0 &&
    visibleQuestions.every(
      (q) =>
        snapshot.questions[q.id]?.currentChoice !== null &&
        snapshot.questions[q.id]?.currentChoice !== undefined,
    );
  const activeSetTimer = activeMaterialId
    ? (setTimers[activeMaterialId] ?? { elapsedSeconds: 0, paused: false })
    : null;

  // 提升后的整套计时器：在逐题专注 ↔ 整组视图之间切换永不归零
  useEffect(() => {
    if (!activeMaterialId || activeMaterialAllAnswered) return;
    if (activeSetTimer?.paused) return;
    const id = window.setInterval(() => {
      setSetTimers((prev) => {
        const cur = prev[activeMaterialId] ?? { elapsedSeconds: 0, paused: false };
        if (cur.paused) return prev;
        return {
          ...prev,
          [activeMaterialId]: {
            ...cur,
            elapsedSeconds: cur.elapsedSeconds + 1,
          },
        };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeMaterialAllAnswered, activeMaterialId, activeSetTimer?.paused]);

  const toggleActiveSetTimerPause = useCallback(() => {
    if (!activeMaterialId) return;
    setSetTimers((prev) => {
      const cur = prev[activeMaterialId] ?? { elapsedSeconds: 0, paused: false };
      return {
        ...prev,
        [activeMaterialId]: { ...cur, paused: !cur.paused },
      };
    });
  }, [activeMaterialId]);

  const resetActiveSetTimer = useCallback(() => {
    if (!activeMaterialId) return;
    setSetTimers((prev) => ({
      ...prev,
      [activeMaterialId]: { elapsedSeconds: 0, paused: false },
    }));
  }, [activeMaterialId]);

  const safeCursor = Math.min(cursor, Math.max(0, visibleQuestions.length - 1));

  // 统计本节作答进度（开启「仅刷 4 选项公考题」时按公考子集判定过关）
  const evaluationPool = useMemo(() => {
    if (!fourOptionOnly) return questions;
    const filtered = questions.filter(
      (q) => q.sourceTier !== "gmat-ext" && !q.isFiveOption,
    );
    return filtered.length > 0 ? filtered : questions;
  }, [fourOptionOnly, questions]);

  const lessonSummary = useMemo(() => {
    let answered = 0;
    let latestCorrect = 0;
    let qualifiedCorrect = 0;
    let firstSamples = 0;
    let firstCorrect = 0;
    let selfReportedMethodGapCount = 0;
    const wrongIds: string[] = [];
    let trackedDurationMs = 0;
    let trackedCount = 0;
    const slowQuestions: Array<{ index: number; seconds: number }> = [];

    for (let i = 0; i < evaluationPool.length; i += 1) {
      const q = evaluationPool[i]!;
      const s = snapshot.questions[q.id];
      if (!s) continue;
      const hasFailTag = s.errorTags.some((t) =>
        XINGCE_DOWNGRADE_ERROR_TAGS.has(t),
      );
      if (s.currentChoice !== null) {
        answered += 1;
        if (s.currentCorrect) {
          latestCorrect += 1;
          if (hasFailTag) {
            selfReportedMethodGapCount += 1;
          } else if (s.firstAttemptCorrect === true || s.streak >= 2) {
            // 仅首答即对（且未自报方法错）或经多次间隔复习独立答对，才计入有效过关分子
            qualifiedCorrect += 1;
          }
        } else {
          wrongIds.push(q.id);
        }
      }
      if (s.firstAttemptCorrect !== null) {
        firstSamples += 1;
        if (s.firstAttemptCorrect) firstCorrect += 1;
      }
      const dur = questionDurationsMs[q.id];
      if (typeof dur === "number" && dur > 0) {
        trackedDurationMs += dur;
        trackedCount += 1;
        const sec = Math.round(dur / 1000);
        if (sec > 80) {
          slowQuestions.push({ index: i + 1, seconds: sec });
        }
      }
    }

    const materialSetPacing = groups
      .filter((g) => Boolean(g.materialGroupId))
      .map((g, idx) => {
        const firstQ = g.questionIds.length > 0 ? questionMap.get(g.questionIds[0]!) : undefined;
        const targetSec =
          firstQ?.materialGroup?.targetSeconds ??
          g.targetSeconds ??
          (g.questionIds.length >= 5 ? 420 : g.questionIds.length * 90);
        const timer = g.materialGroupId ? setTimers[g.materialGroupId] : undefined;
        const sumDurSec = Math.round(
          g.questionIds.reduce((sum, qid) => sum + (questionDurationsMs[qid] ?? 0), 0) / 1000,
        );
        const elapsedSec =
          timer && timer.elapsedSeconds > 0 ? timer.elapsedSeconds : sumDurSec;
        return {
          id: g.id,
          label: g.title || `套题 ${idx + 1}`,
          elapsedSec,
          targetSec,
          overBudget: elapsedSec > 0 && elapsedSec > targetSec,
        };
      })
      .filter((item) => item.elapsedSec > 0);

    const total = evaluationPool.length;
    const allAnswered = total > 0 && answered === total;
    const latestPct = total > 0 ? (latestCorrect / total) * 100 : 0;
    const qualifiedPct = total > 0 ? (qualifiedCorrect / total) * 100 : 0;
    const firstPct =
      firstSamples > 0 ? (firstCorrect / firstSamples) * 100 : null;
    const totalSec = Math.round(trackedDurationMs / 1000);
    const avgSec = trackedCount > 0 ? Math.round(totalSec / trackedCount) : null;
    const needsSpeedup =
      (avgSec !== null && avgSec > 75) ||
      slowQuestions.length > 0 ||
      materialSetPacing.some((p) => p.overBudget);

    return {
      total,
      answered,
      latestCorrect,
      qualifiedCorrect,
      allAnswered,
      latestPct,
      qualifiedPct,
      firstPct,
      selfReportedMethodGapCount,
      wrongIds,
      trackedCount,
      totalSec,
      avgSec,
      slowQuestions,
      materialSetPacing,
      needsSpeedup,
    };
  }, [evaluationPool, groups, questionDurationsMs, questionMap, setTimers, snapshot.questions]);

  const currentLessonStatus = snapshot.lessons[lessonId]?.status ?? "unstarted";
  const lastReportedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!lessonSummary.allAnswered) {
      lastReportedRef.current = null;
      return;
    }
    const desired = lessonSummary.qualifiedPct >= 80 ? "mastered" : "methods_read";
    if (currentLessonStatus === desired) {
      return;
    }
    const key = `${lessonId}:${desired}:${Math.round(lessonSummary.qualifiedPct)}`;
    if (lastReportedRef.current === key) return;
    lastReportedRef.current = key;
    onCompletionEvaluated?.(lessonSummary.qualifiedPct);
  }, [
    currentLessonStatus,
    lessonId,
    lessonSummary.allAnswered,
    lessonSummary.qualifiedPct,
    onCompletionEvaluated,
  ]);

  // 键盘切题（仅逐题模式且焦点不在输入框时）
  useEffect(() => {
    if (layout !== "focus") return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "ArrowLeft") {
        setCursor((c) => Math.max(0, c - 1));
      } else if (event.key === "ArrowRight") {
        setCursor((c) => Math.min(visibleQuestions.length - 1, c + 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [layout, visibleQuestions.length]);

  if (questions.length === 0) {
    return (
      <div className="riso-sheet p-6 text-center text-sm text-muted">
        本节为方法导学页，没有独立盲测题。
      </div>
    );
  }

  const currentQuestion = visibleQuestions[safeCursor] ?? null;

  return (
    <div className="space-y-4">
      {/* 控制条：分组 + 公考 4 选过滤 + 逐题/整组视图切换 */}
      <div className="riso-sheet flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {groups.length > 1
            ? groups.map((group) => {
                const doneInGroup = group.questionIds.filter(
                  (id) => snapshot.questions[id]?.currentChoice !== null && snapshot.questions[id]?.currentChoice !== undefined,
                ).length;
                const active = group.id === activeGroupId;
                return (
                  <button
                    key={group.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setActiveGroupId(group.id);
                      setCursor(0);
                    }}
                    className={cn(
                      "max-w-full rounded-control border px-2.5 py-1 text-left text-xs transition-colors",
                      active
                        ? "border-mark bg-mark-soft font-medium text-ink"
                        : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {group.title.replace(/（\s*\d+\s*题\s*）$/u, "").trim()}{" "}
                    <span className="font-mono text-2xs num text-subtle">
                      ({doneInGroup}/{group.questionIds.length})
                    </span>
                  </button>
                );
              })
            : (
                <span className="font-mono text-xs num text-muted">
                  本节进度：{lessonSummary.answered}/{lessonSummary.total} 题 · 对{" "}
                  {lessonSummary.latestCorrect}
                  {lessonSummary.selfReportedMethodGapCount > 0
                    ? `（含自报蒙对/方法错 ${lessonSummary.selfReportedMethodGapCount}，有效过关分子 ${lessonSummary.qualifiedCorrect}）`
                    : ""}
                </span>
              )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeGroup?.targetSeconds && !activeMaterialGroup ? (
            <span
              className="rounded-control border border-line bg-surface-2/70 px-2 py-1 font-mono text-2xs num text-muted"
              title="按考场数学运算 60–75 秒/题节奏测算"
            >
              建议限时 {Math.max(1, Math.round(activeGroup.targetSeconds / 60))} 分钟
            </span>
          ) : null}
          {hasFiveOptionExt ? (
            <button
              type="button"
              onClick={() => {
                setFourOptionOnly((v) => !v);
                setCursor(0);
              }}
              aria-pressed={fourOptionOnly}
              className={cn(
                "inline-flex items-center gap-1 rounded-control border px-2.5 py-1 text-xs transition-colors",
                fourOptionOnly
                  ? "border-accent bg-accent-soft font-medium text-accent"
                  : "border-line text-muted hover:text-ink",
              )}
            >
              <Filter className="size-3" aria-hidden />
              仅刷 4 选项公考题
            </button>
          ) : null}

          <div
            role="group"
            aria-label="做题视图模式"
            className="inline-flex rounded-control border border-line bg-surface-2 p-0.5 text-xs"
          >
            <button
              type="button"
              aria-pressed={layout === "focus"}
              onClick={() => setLayout("focus")}
              className={cn(
                "tap-compact inline-flex h-7 items-center gap-1 rounded-[4px] px-2.5 transition-colors",
                layout === "focus"
                  ? "bg-surface font-medium text-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              <Play className="size-3" aria-hidden />
              逐题专注
            </button>
            <button
              type="button"
              aria-pressed={layout === "list"}
              onClick={() => setLayout("list")}
              className={cn(
                "tap-compact inline-flex h-7 items-center gap-1 rounded-[4px] px-2.5 transition-colors",
                layout === "list"
                  ? "bg-surface font-medium text-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              <LayoutList className="size-3" aria-hidden />
              整组视图
            </button>
          </div>
        </div>
      </div>

      {/* 题目展示区 */}
      {visibleQuestions.length === 0 ? (
        <div className="riso-sheet space-y-3 p-6 text-center text-sm text-muted">
          <p>
            当前题组全部为 5 选项/管综拓展题（已隐藏{" "}
            <span className="font-mono num text-ink">
              {hiddenFiveOptionCount}
            </span>{" "}
            题）；关闭「仅刷 4 选项公考题」或切换其他题组即可查看。
          </p>
          {fourOptionOnly && rawGroupQuestions.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setFourOptionOnly(false);
                setCursor(0);
              }}
              className="inline-flex items-center gap-1.5 rounded-control border border-accent bg-accent-soft px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:opacity-90"
            >
              关闭过滤，显示全部 {rawGroupQuestions.length} 题
            </button>
          ) : null}
        </div>
      ) : layout === "focus" && activeMaterialGroup ? (
        <MaterialSetRunner
          key={activeMaterialGroup.id}
          materialGroup={activeMaterialGroup}
          questions={visibleQuestions}
          courseKey={courseKey}
          cursor={safeCursor}
          onCursorChange={setCursor}
          onOpenSourcePage={onOpenSourcePage}
          elapsedSeconds={activeSetTimer?.elapsedSeconds ?? 0}
          timerPaused={activeSetTimer?.paused ?? false}
          onTogglePause={toggleActiveSetTimerPause}
          onResetTimer={resetActiveSetTimer}
          onQuestionSubmitted={recordQuestionDuration}
        />
      ) : layout === "focus" && currentQuestion ? (
        <div className="space-y-3">
          {/* 题号圆点导航条 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {visibleQuestions.map((vq, idx) => {
                const st = snapshot.questions[vq.id];
                const isCur = idx === safeCursor;
                const done = st?.currentChoice !== null && st?.currentChoice !== undefined;
                const ok = st?.currentCorrect === true;
                const isSkipped = !done && skippedIds.has(vq.id);

                return (
                  <button
                    key={vq.id}
                    type="button"
                    aria-label={
                      isSkipped
                        ? `跳到第 ${idx + 1} 题（已标暂跳过）`
                        : `跳到第 ${idx + 1} 题`
                    }
                    aria-current={isCur ? "step" : undefined}
                    onClick={() => setCursor(idx)}
                    className={cn(
                      "tap-expand grid size-9 sm:size-8 place-items-center rounded-[4px] border font-mono text-xs num transition-colors",
                      isCur
                        ? "border-mark bg-mark font-semibold text-mark-ink"
                        : done
                          ? ok
                            ? "border-positive/40 bg-positive-soft text-positive"
                            : "border-negative/40 bg-negative-soft text-negative"
                          : isSkipped
                            ? "border-warning/60 bg-warning-soft text-warning"
                            : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {snapshot.questions[currentQuestion.id]?.currentChoice == null ? (
                <button
                  type="button"
                  aria-pressed={skippedIds.has(currentQuestion.id)}
                  onClick={() => {
                    const qid = currentQuestion.id;
                    const wasSkipped = skippedIds.has(qid);
                    setSkippedIds((prev) => {
                      const next = new Set(prev);
                      if (wasSkipped) next.delete(qid);
                      else next.add(qid);
                      return next;
                    });
                    if (!wasSkipped && safeCursor < visibleQuestions.length - 1) {
                      setCursor((c) => Math.min(visibleQuestions.length - 1, c + 1));
                    }
                  }}
                  className={cn(
                    "tap-expand inline-flex min-h-9 sm:min-h-8 items-center gap-1 rounded-control border px-2.5 py-1 text-xs transition-colors",
                    skippedIds.has(currentQuestion.id)
                      ? "border-warning/60 bg-warning-soft font-medium text-warning"
                      : "border-line bg-surface text-muted hover:border-warning/50 hover:text-warning",
                  )}
                >
                  {skippedIds.has(currentQuestion.id) ? "已标跳过" : "暂跳过"}
                </button>
              ) : null}
              <button
                type="button"
                disabled={safeCursor <= 0}
                onClick={() => setCursor((c) => Math.max(0, c - 1))}
                className="tap-expand inline-flex min-h-9 sm:min-h-8 items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-xs text-ink disabled:opacity-40"
              >
                <ArrowLeft className="size-3" aria-hidden />
                上一题
              </button>
              <button
                type="button"
                disabled={safeCursor >= visibleQuestions.length - 1}
                onClick={() =>
                  setCursor((c) => Math.min(visibleQuestions.length - 1, c + 1))
                }
                className="tap-expand inline-flex min-h-9 sm:min-h-8 items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-xs text-ink disabled:opacity-40"
              >
                下一题
                <ArrowRight className="size-3" aria-hidden />
              </button>
            </div>
          </div>

          <PracticeQuestionView
            key={currentQuestion.id}
            question={currentQuestion}
            indexLabel={`第 ${safeCursor + 1} / ${visibleQuestions.length} 题`}
            courseKey={courseKey}
            globalShortcuts
            onOpenSourcePage={onOpenSourcePage}
            onBackToMethods={onBackToMethods}
            onSubmitted={(correct, durationMs) =>
              recordQuestionDuration(currentQuestion.id, correct, durationMs)
            }
          />
        </div>
      ) : (
        <div className="space-y-4">
          {activeMaterialGroup ? (
            <section className="riso-sheet p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setListMaterialOpen((v) => !v)}
                  aria-expanded={listMaterialOpen}
                  className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-[4px] border border-accent/30 bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                      共享材料 · 共 {visibleQuestions.length} 问
                    </span>
                    <span className="text-xs font-medium text-ink">
                      {activeMaterialGroup.title}
                    </span>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 text-2xs text-subtle">
                    {listMaterialOpen ? "收起材料" : "展开材料"}
                    {listMaterialOpen ? (
                      <ChevronDown className="size-3.5" aria-hidden />
                    ) : (
                      <ChevronRight className="size-3.5" aria-hidden />
                    )}
                  </span>
                </button>

                {activeSetTimer ? (
                  <div
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 rounded-control border px-2 py-1 font-mono text-xs num",
                      activeSetTimer.elapsedSeconds > activeMaterialTargetSec
                        ? "border-negative/40 bg-negative-soft text-negative"
                        : "border-line bg-surface-2 text-muted",
                    )}
                    title={`全套参考限时 ${formatClock(activeMaterialTargetSec)}（切换视图不归零）`}
                  >
                    <Clock className="size-3" strokeWidth={1.5} aria-hidden />
                    <span>{formatClock(activeSetTimer.elapsedSeconds)}</span>
                    <span className="text-subtle">
                      / {formatClock(activeMaterialTargetSec)}
                    </span>
                    <button
                      type="button"
                      onClick={toggleActiveSetTimerPause}
                      aria-label={activeSetTimer.paused ? "继续整套计时" : "暂停整套计时"}
                      className="tap-expand ml-0.5 inline-flex size-6 items-center justify-center rounded-[4px] text-muted hover:bg-surface hover:text-ink"
                    >
                      {activeSetTimer.paused ? (
                        <Play className="size-3" strokeWidth={1.5} aria-hidden />
                      ) : (
                        <Pause className="size-3" strokeWidth={1.5} aria-hidden />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={resetActiveSetTimer}
                      aria-label="重置整套计时"
                      className="tap-expand inline-flex size-6 items-center justify-center rounded-[4px] text-muted hover:bg-surface hover:text-ink"
                    >
                      <RotateCcw className="size-3" strokeWidth={1.5} aria-hidden />
                    </button>
                  </div>
                ) : null}
              </div>
              {listMaterialOpen ? (
                <HintHighlightProvider>
                  <div className="mt-3 space-y-3 border-t border-line pt-3">
                    {typeof activeMaterialGroup.stem === "string" ? (
                      <div className="whitespace-pre-wrap text-[length:calc(14px*var(--wb-scale,1))] leading-[1.85] text-ink">
                        {activeMaterialGroup.stem}
                      </div>
                    ) : (
                      <HighlightedParagraph
                        tokens={activeMaterialGroup.stem}
                        tutorialKey={courseKey}
                        className="text-[length:calc(14px*var(--wb-scale,1))] leading-[1.85]"
                      />
                    )}
                    {activeMaterialGroup.stemTable ? (
                      <DataTable
                        table={activeMaterialGroup.stemTable}
                        renderText={(tokens) => (
                          <HighlightedRichText
                            tokens={tokens}
                            tutorialKey={courseKey}
                          />
                        )}
                      />
                    ) : null}
                    {activeMaterialGroup.stemMedia ? (
                      <Figure
                        media={activeMaterialGroup.stemMedia}
                        tutorialKey={courseKey}
                        zoomable
                      />
                    ) : null}
                  </div>
                </HintHighlightProvider>
              ) : null}
            </section>
          ) : null}

          {visibleQuestions.map((vq, idx) => (
            <PracticeQuestionView
              key={vq.id}
              question={vq}
              indexLabel={
                activeMaterialGroup
                  ? `第 ${idx + 1} / ${visibleQuestions.length} 问`
                  : `第 ${idx + 1} / ${visibleQuestions.length} 题`
              }
              courseKey={courseKey}
              clockEpoch={listClockSeq}
              hideSharedMaterial={Boolean(activeMaterialGroup)}
              onOpenSourcePage={onOpenSourcePage}
              onBackToMethods={onBackToMethods}
              onSubmitted={(correct, durationMs) =>
                recordQuestionDuration(vq.id, correct, durationMs)
              }
            />
          ))}
        </div>
      )}

      {/* 本节盲测全部作答后显示结算卡片 */}
      {lessonSummary.allAnswered ? (
        <section
          data-lesson-summary
          className={cn(
            "rounded-card border p-5",
            lessonSummary.qualifiedPct >= 80
              ? "border-positive/40 bg-positive-soft"
              : "border-warning/40 bg-warning-soft/50",
          )}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <p
                  className={cn(
                    "flex items-center gap-1.5 text-sm font-semibold",
                    lessonSummary.qualifiedPct >= 80
                      ? "text-positive"
                      : "text-ink",
                  )}
                >
                  <CheckCircle2 className="size-4" aria-hidden />
                  本节盲测已全部作答（{lessonSummary.total} 题）
                </p>
                {lessonSummary.needsSpeedup ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-warning/50 bg-warning-soft px-2 py-0.5 text-2xs font-bold text-warning">
                    <AlertTriangle className="size-3" aria-hidden />
                    需提速（考场建议 ≤75s/题）
                  </span>
                ) : null}
              </div>
              <p className="font-mono text-xs num text-ink">
                当前正确率 {lessonSummary.latestPct.toFixed(1)}%（
                {lessonSummary.latestCorrect}/{lessonSummary.total}）
                {lessonSummary.selfReportedMethodGapCount > 0
                  ? ` · 有效过关 ${lessonSummary.qualifiedPct.toFixed(1)}%（${lessonSummary.qualifiedCorrect}/${lessonSummary.total}，已排除 ${lessonSummary.selfReportedMethodGapCount} 道自报蒙对/方法错）`
                  : ""}
                {lessonSummary.firstPct !== null
                  ? ` · 历史首答 ${lessonSummary.firstPct.toFixed(1)}%`
                  : ""}
                {lessonSummary.qualifiedPct >= 80
                  ? " · 已达到「已过关」标准 ✓"
                  : lessonSummary.latestPct >= 80
                    ? " · 已当场订正，但首答未达 80%（或含自报方法错），需经次日间隔复习独立答对后自动过关"
                    : " · 错题已记入次日巩固 + FSRS 智能间隔复习"}
              </p>
              {lessonSummary.trackedCount > 0 ||
              lessonSummary.materialSetPacing.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 pt-0.5 font-mono text-2xs num text-muted">
                  {lessonSummary.trackedCount > 0 ? (
                    <span>
                      本次用时 {formatClock(lessonSummary.totalSec)} · 均时{" "}
                      {lessonSummary.avgSec}s/题
                    </span>
                  ) : null}
                  {lessonSummary.slowQuestions.length > 0 ? (
                    <span className="text-warning">
                      超 80s 题：
                      {lessonSummary.slowQuestions
                        .map((item) => `第 ${item.index} 题(${item.seconds}s)`)
                        .join("、")}
                    </span>
                  ) : null}
                  {lessonSummary.materialSetPacing.map((p) => (
                    <span
                      key={p.id}
                      className={cn(
                        "rounded-[4px] border px-1.5 py-0.5 font-semibold",
                        p.overBudget
                          ? "border-negative/40 bg-negative-soft text-negative"
                          : "border-positive/40 bg-surface text-positive",
                      )}
                    >
                      {p.label} {formatClock(p.elapsedSec)}/{formatClock(p.targetSec)}{" "}
                      {p.overBudget ? "超时" : "达标"}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {lessonSummary.wrongIds.length > 0 ? (
                <button
                  type="button"
                  onClick={() => redoQuestions(lessonSummary.wrongIds)}
                  className="inline-flex items-center gap-1 rounded-control border border-negative/40 bg-surface px-3 py-1.5 text-xs font-medium text-negative hover:bg-negative-soft"
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  一键重做 {lessonSummary.wrongIds.length} 道错题
                </button>
              ) : null}
              <Link
                href={`/tutorials/notebook?tab=wrong&course=${courseKey}`}
                className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-3 py-1.5 text-xs text-ink hover:bg-surface-2"
              >
                打开讲义夹
              </Link>
              {nextLesson ? (
                <Link
                  href={`${basePath}/${nextLesson.lessonId}`}
                  className="inline-flex items-center gap-1.5 rounded-control bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-ink hover:bg-accent-strong"
                >
                  下一讲：{nextLesson.title}
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
