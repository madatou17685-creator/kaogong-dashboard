"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Filter,
  LayoutList,
  Play,
  RotateCcw,
} from "lucide-react";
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
  onCompletionEvaluated?: (accuracyPct: number) => void;
}) {
  const { snapshot, redoQuestions } = useLearningSession();

  const [activeGroupId, setActiveGroupId] = useState<string>(
    groups[0]?.id ?? "core",
  );
  const [fourOptionOnly, setFourOptionOnly] = useState(false);
  const [layout, setLayout] = useState<RunnerLayout>("focus");
  const [listMaterialOpen, setListMaterialOpen] = useState(true);
  const [cursor, setCursor] = useState(0);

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
    let firstSamples = 0;
    let firstCorrect = 0;
    const wrongIds: string[] = [];

    for (const q of evaluationPool) {
      const s = snapshot.questions[q.id];
      if (!s) continue;
      if (s.currentChoice !== null) {
        answered += 1;
        if (s.currentCorrect) latestCorrect += 1;
        else wrongIds.push(q.id);
      }
      if (s.firstAttemptCorrect !== null) {
        firstSamples += 1;
        if (s.firstAttemptCorrect) firstCorrect += 1;
      }
    }

    const total = evaluationPool.length;
    const allAnswered = total > 0 && answered === total;
    const latestPct = total > 0 ? (latestCorrect / total) * 100 : 0;
    const firstPct =
      firstSamples > 0 ? (firstCorrect / firstSamples) * 100 : null;

    return {
      total,
      answered,
      latestCorrect,
      allAnswered,
      latestPct,
      firstPct,
      wrongIds,
    };
  }, [evaluationPool, snapshot.questions]);

  const currentLessonStatus = snapshot.lessons[lessonId]?.status ?? "unstarted";
  const lastReportedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!lessonSummary.allAnswered) {
      lastReportedRef.current = null;
      return;
    }
    const desired = lessonSummary.latestPct >= 80 ? "mastered" : "methods_read";
    if (
      currentLessonStatus === "mastered" ||
      currentLessonStatus === desired
    ) {
      return;
    }
    const key = `${lessonId}:${desired}:${Math.round(lessonSummary.latestPct)}`;
    if (lastReportedRef.current === key) return;
    lastReportedRef.current = key;
    onCompletionEvaluated?.(lessonSummary.latestPct);
  }, [
    currentLessonStatus,
    lessonId,
    lessonSummary.allAnswered,
    lessonSummary.latestPct,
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
                      "rounded-control border px-2.5 py-1 text-xs transition-colors",
                      active
                        ? "border-mark bg-mark-soft font-medium text-ink"
                        : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {group.title}{" "}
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

                return (
                  <button
                    key={vq.id}
                    type="button"
                    aria-label={`跳到第 ${idx + 1} 题`}
                    aria-current={isCur ? "step" : undefined}
                    onClick={() => setCursor(idx)}
                    className={cn(
                      "tap-expand grid size-8 place-items-center rounded-[4px] border font-mono text-xs num transition-colors",
                      isCur
                        ? "border-mark bg-mark font-semibold text-mark-ink"
                        : done
                          ? ok
                            ? "border-positive/40 bg-positive-soft text-positive"
                            : "border-negative/40 bg-negative-soft text-negative"
                          : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safeCursor <= 0}
                onClick={() => setCursor((c) => Math.max(0, c - 1))}
                className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-xs text-ink disabled:opacity-40"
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
                className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-xs text-ink disabled:opacity-40"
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
          />
        </div>
      ) : (
        <div className="space-y-4">
          {activeMaterialGroup ? (
            <section className="riso-sheet p-4">
              <button
                type="button"
                onClick={() => setListMaterialOpen((v) => !v)}
                aria-expanded={listMaterialOpen}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-[4px] border border-accent/30 bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                    共享材料 · 共 {visibleQuestions.length} 问
                  </span>
                  <span className="text-xs font-medium text-ink">
                    {activeMaterialGroup.title}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-2xs text-subtle">
                  {listMaterialOpen ? "收起材料" : "展开材料"}
                  {listMaterialOpen ? (
                    <ChevronDown className="size-3.5" aria-hidden />
                  ) : (
                    <ChevronRight className="size-3.5" aria-hidden />
                  )}
                </span>
              </button>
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
              hideSharedMaterial={Boolean(activeMaterialGroup)}
              onOpenSourcePage={onOpenSourcePage}
            />
          ))}
        </div>
      )}

      {/* 本节盲测全部作答后显示结算卡片 */}
      {lessonSummary.allAnswered ? (
        <section
          data-lesson-summary
          className="rounded-card border border-positive/40 bg-positive-soft p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-positive">
                <CheckCircle2 className="size-4" aria-hidden />
                本节盲测已全部作答（{lessonSummary.total} 题）
              </p>
              <p className="font-mono text-xs num text-ink">
                当前正确率 {lessonSummary.latestPct.toFixed(1)}%（
                {lessonSummary.latestCorrect}/{lessonSummary.total}）
                {lessonSummary.firstPct !== null
                  ? ` · 历史首答 ${lessonSummary.firstPct.toFixed(1)}%`
                  : ""}
                {lessonSummary.latestPct >= 80
                  ? " · 已达到「已过关」标准 ✓"
                  : " · 错题已自动排入 3/7/14 天复习队列"}
              </p>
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
