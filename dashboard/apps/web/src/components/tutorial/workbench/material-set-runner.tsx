"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import type { MaterialGroupIR, PracticeQuestionIR } from "@kg/tutorial/ir-types";
import { DataTable } from "@/components/tutorial/blocks/data-table";
import { Figure } from "@/components/tutorial/figure";
import {
  HintHighlightProvider,
  HighlightedParagraph,
  HighlightedRichText,
} from "@/components/tutorial/hint-highlight-context";
import {
  LazyQuestionScratchpad,
  LazyQuestionScratchpadButton,
  type CustomScratchpadStorage,
} from "@/components/tutorial/workbench/lazy-scratchpad";
import { MaterialSlotScratchpad } from "@/components/tutorial/workbench/material-slot-scratchpad";
import { PracticeQuestionView } from "@/components/tutorial/workbench/practice-question-view";
import { useLearningSession } from "@/components/tutorial/workbench/use-learning-session";
import { cn } from "@/lib/cn";

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * 一拖五双栏分屏练习器：
 * - 左侧固定共享题干、整套计时器、跨问公共手写笔迹层及双层结构化槽位草稿；
 * - 右侧切换并独立作答各子问，切换子问时左侧材料与公共草稿零丢失、零抖动。
 */
export function MaterialSetRunner({
  materialGroup,
  questions,
  courseKey,
  cursor,
  onCursorChange,
  onOpenSourcePage,
  elapsedSeconds: controlledElapsedSeconds,
  timerPaused: controlledTimerPaused,
  onTogglePause,
  onResetTimer,
  onQuestionSubmitted,
  renderMaterialBody,
  renderQuestionView,
  customScratchpadStorage,
  showWideMaterialToggle = false,
}: {
  materialGroup: MaterialGroupIR;
  questions: PracticeQuestionIR[];
  courseKey: string;
  cursor: number;
  onCursorChange: (nextIndex: number) => void;
  onOpenSourcePage?: (pageNumber: number) => void;
  /** 可选受控整套计时器：由 PracticeRunner 提升状态，切「逐题专注 ↔ 整组视图」不清零 */
  elapsedSeconds?: number;
  timerPaused?: boolean;
  onTogglePause?: () => void;
  onResetTimer?: () => void;
  onQuestionSubmitted?: (
    questionId: string,
    correct: boolean,
    durationMs?: number,
  ) => void;
  /** 可选自定义左栏材料正文（如独立题库的有序块 + 提交后定位高亮） */
  renderMaterialBody?: () => ReactNode;
  /** 可选自定义右栏作答卡片（如独立题库服务端判分与防剧透解析插槽） */
  renderQuestionView?: (question: PracticeQuestionIR, index: number) => ReactNode;
  /** 可选自定义手写草稿存储（如 /qbank 统一走 /api/qbank 写入） */
  customScratchpadStorage?: CustomScratchpadStorage;
  /** 桌面端显示「宽栏看表」切换按钮 */
  showWideMaterialToggle?: boolean;
}) {
  const { snapshot } = useLearningSession();
  const safeCursor = Math.min(Math.max(0, cursor), Math.max(0, questions.length - 1));
  const currentQuestion = questions[safeCursor] ?? questions[0];

  const [scratchpadEditing, setScratchpadEditing] = useState(false);
  const [mobileMaterialOpen, setMobileMaterialOpen] = useState(true);
  const [wideMaterialPane, setWideMaterialPane] = useState(false);
  const [internalElapsedSeconds, setInternalElapsedSeconds] = useState(0);
  const [internalTimerPaused, setInternalTimerPaused] = useState(false);
  const isControlledTimer = controlledElapsedSeconds !== undefined;
  const elapsedSeconds = controlledElapsedSeconds ?? internalElapsedSeconds;
  const timerPaused = controlledTimerPaused ?? internalTimerPaused;

  const targetSeconds =
    materialGroup.targetSeconds ??
    (questions.length >= 5 ? 420 : questions.length * 90);

  // 切换不同题组时重置非受控计时与手写编辑态
  const [prevGroupId, setPrevGroupId] = useState(materialGroup.id);
  if (prevGroupId !== materialGroup.id) {
    setPrevGroupId(materialGroup.id);
    if (!isControlledTimer) {
      setInternalElapsedSeconds(0);
      setInternalTimerPaused(false);
    }
    setScratchpadEditing(false);
  }

  // 全部子问均已有作答记录后自动停止继续累时
  const allAnswered =
    questions.length > 0 &&
    questions.every((q) => snapshot.questions[q.id]?.currentChoice !== null && snapshot.questions[q.id]?.currentChoice !== undefined);

  useEffect(() => {
    if (isControlledTimer || timerPaused || allAnswered) return;
    const id = window.setInterval(() => {
      setInternalElapsedSeconds((sec) => sec + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [allAnswered, isControlledTimer, timerPaused]);

  const handleTogglePause = () => {
    if (onTogglePause) onTogglePause();
    else setInternalTimerPaused((p) => !p);
  };

  const handleResetTimer = () => {
    if (onResetTimer) onResetTimer();
    else {
      setInternalElapsedSeconds(0);
      setInternalTimerPaused(false);
    }
  };

  if (!currentQuestion) return null;

  const setCorrectCount = questions.filter(
    (q) => snapshot.questions[q.id]?.currentCorrect === true,
  ).length;
  const matQuestionId = `mat:${materialGroup.id}`;
  const overTarget = elapsedSeconds > targetSeconds;
  const showSlotScratchpad =
    Boolean(materialGroup.layoutHint) ||
    (materialGroup.slots !== undefined && materialGroup.slots > 0) ||
    Boolean(materialGroup.groupNames && materialGroup.groupNames.length > 0);

  return (
    <div
      data-testid="material-set-runner"
      data-material-group-id={materialGroup.id}
      className={cn(
        "grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start",
        scratchpadEditing && "pb-24 lg:pb-0",
      )}
    >
      {/* ── 左栏：共享题干 + 整套计时 + 公共手写 & 结构化草稿 ─────────── */}
      <aside
        className={cn(
          "min-w-0 lg:sticky lg:top-[calc(var(--sticky-chrome-h,56px)+1rem)] lg:max-h-[calc(100dvh-var(--sticky-chrome-h,56px)-2rem)] lg:overflow-y-auto",
          wideMaterialPane ? "lg:col-span-7" : "lg:col-span-5",
        )}
      >
        <HintHighlightProvider>
          <section className="riso-sheet relative space-y-3 p-4">
            <LazyQuestionScratchpad
              questionId={matQuestionId}
              courseKey={courseKey}
              editing={scratchpadEditing}
              onExit={() => setScratchpadEditing(false)}
              customStorage={customScratchpadStorage}
            />

            {/* 题组头部 + 计时器 + 手写草稿按钮 */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-[4px] border border-accent/30 bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                    共享材料 · 共 {questions.length} 问
                  </span>
                  <span className="truncate text-xs font-medium text-ink">
                    {materialGroup.title}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div
                  className={cn(
                    "inline-flex items-center gap-1 rounded-control border px-2 py-1 font-mono text-xs num",
                    overTarget
                      ? "border-negative/40 bg-negative-soft text-negative"
                      : "border-line bg-surface-2 text-muted",
                  )}
                  title={`全套参考限时 ${formatClock(targetSeconds)}`}
                >
                  <Clock className="size-3" strokeWidth={1.5} aria-hidden />
                  <span>{formatClock(elapsedSeconds)}</span>
                  <span className="text-subtle">/ {formatClock(targetSeconds)}</span>
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    aria-label={timerPaused ? "继续整套计时" : "暂停整套计时"}
                    className="tap-expand ml-0.5 inline-flex size-7 items-center justify-center rounded-[4px] text-muted hover:bg-surface hover:text-ink"
                  >
                    {timerPaused ? (
                      <Play className="size-3" strokeWidth={1.5} aria-hidden />
                    ) : (
                      <Pause className="size-3" strokeWidth={1.5} aria-hidden />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleResetTimer}
                    aria-label="重置整套计时"
                    className="tap-expand inline-flex size-7 items-center justify-center rounded-[4px] text-muted hover:bg-surface hover:text-ink"
                  >
                    <RotateCcw className="size-3" strokeWidth={1.5} aria-hidden />
                  </button>
                </div>

                {showWideMaterialToggle ? (
                  <button
                    type="button"
                    onClick={() => setWideMaterialPane((v) => !v)}
                    aria-pressed={wideMaterialPane}
                    className="hidden items-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-2xs font-medium text-muted hover:border-line-strong hover:text-ink lg:inline-flex"
                  >
                    {wideMaterialPane ? (
                      <>
                        <Minimize2 className="size-3" aria-hidden />
                        恢复分栏
                      </>
                    ) : (
                      <>
                        <Maximize2 className="size-3" aria-hidden />
                        宽栏看表
                      </>
                    )}
                  </button>
                ) : null}

                <LazyQuestionScratchpadButton
                  questionId={matQuestionId}
                  courseKey={courseKey}
                  editing={scratchpadEditing}
                  onToggle={() => setScratchpadEditing((v) => !v)}
                  customStorage={customScratchpadStorage}
                />
                <button
                  type="button"
                  onClick={() => setMobileMaterialOpen((v) => !v)}
                  className="tap-control inline-flex min-h-8 items-center rounded-control border border-line bg-surface-2 px-2 py-1 text-2xs font-medium text-muted hover:text-ink lg:hidden"
                >
                  {mobileMaterialOpen ? "收起材料" : "展开材料"}
                </button>
              </div>
            </div>

            {/* 共同题干正文 */}
            <div
              className={cn("space-y-3", !mobileMaterialOpen && "hidden lg:block")}
              data-testid="shared-material-stem"
            >
              {renderMaterialBody ? (
                renderMaterialBody()
              ) : (
                <>
                  {typeof materialGroup.stem === "string" ? (
                    <div className="whitespace-pre-wrap text-[length:calc(14px*var(--wb-scale,1))] leading-[1.85] text-ink">
                      {materialGroup.stem}
                    </div>
                  ) : (
                    <HighlightedParagraph
                      tokens={materialGroup.stem}
                      tutorialKey={courseKey}
                      className="text-[length:calc(14px*var(--wb-scale,1))] leading-[1.85]"
                    />
                  )}

                  {materialGroup.stemTable ? (
                    <DataTable
                      table={materialGroup.stemTable}
                      renderText={(tokens) => (
                        <HighlightedRichText
                          tokens={tokens}
                          tutorialKey={courseKey}
                        />
                      )}
                    />
                  ) : null}

                  {materialGroup.stemMedia ? (
                    <Figure
                      media={materialGroup.stemMedia}
                      tutorialKey={courseKey}
                      zoomable
                    />
                  ) : null}
                </>
              )}
            </div>

            {/* 双层结构化槽位草稿（仅一拖五/队列/分组类显示，避免资料分析串味） */}
            {showSlotScratchpad ? (
              <div className={cn(!mobileMaterialOpen && "hidden lg:block")}>
                <MaterialSlotScratchpad
                  materialGroup={materialGroup}
                  activeQuestionId={currentQuestion.id}
                />
              </div>
            ) : null}
          </section>
        </HintHighlightProvider>
      </aside>

      {/* ── 右栏：子问导航 + 独立作答区 ──────────────────────────────── */}
      <div
        className={cn(
          "min-w-0 space-y-3",
          wideMaterialPane ? "lg:col-span-5" : "lg:col-span-7",
        )}
      >
        <div className="riso-sheet flex flex-wrap items-center justify-between gap-2 px-3 py-2">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="本套子问切换">
            {questions.map((sub, idx) => {
              const st = snapshot.questions[sub.id];
              const isCur = idx === safeCursor;
              const done =
                st?.currentChoice !== null && st?.currentChoice !== undefined;
              const ok = st?.currentCorrect === true;

              return (
                <button
                  key={sub.id}
                  type="button"
                  role="tab"
                  aria-selected={isCur}
                  onClick={() => onCursorChange(idx)}
                  className={cn(
                    "tap-expand inline-flex min-h-8 items-center gap-1 rounded-control border px-2.5 py-1 font-mono text-xs num transition-colors",
                    isCur
                      ? "border-mark bg-mark font-semibold text-mark-ink"
                      : done
                        ? ok
                          ? "border-positive/40 bg-positive-soft text-positive"
                          : "border-negative/40 bg-negative-soft text-negative"
                        : "border-line bg-surface-2 text-muted hover:text-ink",
                  )}
                >
                  <span>问 {idx + 1}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safeCursor <= 0}
              onClick={() => onCursorChange(Math.max(0, safeCursor - 1))}
              className="tap-expand inline-flex min-h-8 items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-xs text-ink disabled:opacity-40"
            >
              <ArrowLeft className="size-3" strokeWidth={1.5} aria-hidden />
              上一问
            </button>
            <button
              type="button"
              disabled={safeCursor >= questions.length - 1}
              onClick={() =>
                onCursorChange(Math.min(questions.length - 1, safeCursor + 1))
              }
              className="tap-expand inline-flex min-h-8 items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-xs text-ink disabled:opacity-40"
            >
              下一问
              <ArrowRight className="size-3" strokeWidth={1.5} aria-hidden />
            </button>
          </div>
        </div>

        {allAnswered ? (
          <div className="riso-sheet flex flex-wrap items-center justify-between gap-2 border-positive/35 bg-positive-soft/30 px-3.5 py-2.5 text-xs">
            <span className="font-medium text-ink">
              本套已完成：对 <span className="font-mono num font-semibold">{setCorrectCount}/{questions.length}</span> 问（{((setCorrectCount / questions.length) * 100).toFixed(0)}%）
            </span>
            <span
              className={cn(
                "font-mono num text-2xs font-medium",
                overTarget ? "text-warning" : "text-positive",
              )}
            >
              整套用时 {formatClock(elapsedSeconds)} / 参考 {formatClock(targetSeconds)}（{overTarget ? "建议提速" : "配速达标"}）
            </span>
          </div>
        ) : null}

        {renderQuestionView ? (
          renderQuestionView(currentQuestion, safeCursor)
        ) : (
          <PracticeQuestionView
            key={currentQuestion.id}
            question={currentQuestion}
            indexLabel={`第 ${safeCursor + 1} / ${questions.length} 问`}
            courseKey={courseKey}
            showScratchpad={false}
            hideSharedMaterial={true}
            globalShortcuts
            onOpenSourcePage={onOpenSourcePage}
            onSubmitted={(correct, durationMs) =>
              onQuestionSubmitted?.(currentQuestion.id, correct, durationMs)
            }
          />
        )}
      </div>
    </div>
  );
}
