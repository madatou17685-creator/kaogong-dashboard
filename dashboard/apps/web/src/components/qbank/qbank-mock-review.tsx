"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Maximize2, Minimize2 } from "lucide-react";
import type { QbankSessionRecord } from "@kg/db";
import type {
  QbankRevealedQuestion,
  QbankStructureSpec,
} from "@kg/qbank/types";
import { QbankAnalysisCard } from "@/components/qbank/qbank-analysis-card";
import {
  QbankMaterialBlocks,
  analyzeMaterialLocatorMatches,
} from "@/components/qbank/qbank-material-panel";
import {
  LazyQuestionScratchpad,
  LazyQuestionScratchpadButton,
  type CustomScratchpadStorage,
} from "@/components/tutorial/workbench/lazy-scratchpad";
import {
  PracticeQuestionView,
  type PracticeQuestionSessionAdapter,
} from "@/components/tutorial/workbench/practice-question-view";
import { qbankQuestionToIR } from "@/lib/qbank-adapter";
import type { QbankSetPageData } from "@/lib/queries/qbank";
import { cn } from "@/lib/cn";

export interface QbankFlatEntry {
  materialIndex: number;
  material: QbankSetPageData["set"]["materials"][number];
  subIndex: number;
  question: QbankSetPageData["set"]["materials"][number]["questions"][number];
}

export function QbankMockReview({
  bankKey,
  courseKey,
  structure,
  speedBudgetSec,
  notesHeading,
  reportSession,
  reviewEntries,
  reviewWrongOnly,
  reviewCursor,
  revealedMap,
  locatorHighlights,
  wideMaterialPane,
  onToggleWideMaterialPane,
  onBackToReport,
  onToggleWrongOnly,
  onChangeCursor,
  onToggleLocatorHighlight,
  makeAdapter,
  getScratchpadStorage,
}: {
  bankKey: string;
  courseKey: string;
  structure?: QbankStructureSpec;
  speedBudgetSec: number;
  notesHeading?: string;
  reportSession: QbankSessionRecord;
  reviewEntries: readonly QbankFlatEntry[];
  reviewWrongOnly: boolean;
  reviewCursor: number;
  revealedMap: Readonly<Record<string, QbankRevealedQuestion>>;
  locatorHighlights: Readonly<Record<string, boolean>>;
  wideMaterialPane: boolean;
  onToggleWideMaterialPane: () => void;
  onBackToReport: () => void;
  onToggleWrongOnly: () => void;
  onChangeCursor: (idx: number) => void;
  onToggleLocatorHighlight: (questionId: string) => void;
  makeAdapter: (
    questionId: string,
    forceChoice?: string | null,
    forceCorrect?: boolean | null,
  ) => PracticeQuestionSessionAdapter;
  getScratchpadStorage: (targetId: string) => CustomScratchpadStorage;
}) {
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const isStandalone = structure?.kind === "standalone-sets";
  const hasRefAcc = structure?.hasReferenceAccuracy !== false;

  return (
    <div className="space-y-3">
      <div className="riso-sheet flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBackToReport}
            className="tap-control inline-flex min-h-9 items-center gap-1 rounded-full border border-line-sheet bg-surface px-3 text-xs font-medium text-ink"
          >
            <ArrowLeft className="size-3" aria-hidden />
            返回战报
          </button>
          <span className="text-xs font-medium text-muted">
            当前复盘：
            <span className="font-mono font-bold num text-ink">
              {reviewEntries.length}
            </span>{" "}
            题（{reviewWrongOnly ? "仅错题" : "全部"}）
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleWrongOnly}
          className="tap-control rounded-full border border-line-strong bg-riso-butter px-3 py-1 text-xs font-bold text-riso-ink"
        >
          {reviewWrongOnly ? "切换为全部 20 题" : "仅看错题"}
        </button>
      </div>

      {reviewEntries.length === 0 ? (
        <div className="riso-card p-8 text-center text-sm font-medium text-positive">
          太棒了，本次模考全部答对！
        </div>
      ) : (
        (() => {
          const cur = reviewEntries[reviewCursor] ?? reviewEntries[0]!;
          const rev = revealedMap[cur.question.id];
          const picked = reportSession.answers[cur.question.id] ?? "__GIVE_UP__";
          const isOk = Boolean(rev && picked === rev.answer);
          const curDurationMs =
            reportSession.questionDurationsMs?.[cur.question.id] ?? null;
          const curDurationSec =
            curDurationMs !== null ? Math.round(curDurationMs / 1000) : null;
          const isOverBudget =
            curDurationSec !== null && curDurationSec > speedBudgetSec;
          const adapter = makeAdapter(cur.question.id, picked, isOk);
          const standaloneEntry =
            isStandalone || cur.material.blocks.length === 0;
          const sessionInkTargetId = standaloneEntry
            ? `q:${cur.question.id}:sess:${reportSession.id}`
            : `mat:${cur.material.id}:sess:${reportSession.id}`;
          const scratchpadStorage = getScratchpadStorage(sessionInkTargetId);

          const reviewCardGrid = (
            <div className="riso-sheet space-y-2 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-muted">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-ink">复盘答题卡</span>
                  {standaloneEntry && curDurationSec !== null ? (
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 font-mono text-2xs num",
                        isOverBudget
                          ? "border-negative/40 bg-negative-soft font-semibold text-negative"
                          : "border-line bg-surface-2 text-muted",
                      )}
                    >
                      本题用时 {curDurationSec}s
                      {isOverBudget ? ` · 超 ${speedBudgetSec}s 预算` : ""}
                    </span>
                  ) : null}
                </div>
                <span className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2.5 rounded-[2px] border border-positive/50 bg-positive-soft" />
                    答对
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2.5 rounded-[2px] border border-negative/50 bg-negative-soft" />
                    答错
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2.5 rounded-[2px] border border-dashed border-line bg-surface-2" />
                    未答
                  </span>
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                {reviewEntries.map((e, i) => {
                  const eRev = revealedMap[e.question.id];
                  const ePicked = reportSession.answers[e.question.id];
                  const eResult =
                    !ePicked || ePicked === "__GIVE_UP__"
                      ? "unanswered"
                      : eRev && ePicked === eRev.answer
                        ? "correct"
                        : "wrong";
                  const resultLabel =
                    eResult === "correct"
                      ? "答对"
                      : eResult === "wrong"
                        ? "答错"
                        : "未答";
                  return (
                    <button
                      key={e.question.id}
                      type="button"
                      data-result={eResult}
                      aria-label={`第 ${e.question.questionNo} 题（${resultLabel}）`}
                      aria-current={i === reviewCursor ? "step" : undefined}
                      onClick={() => onChangeCursor(i)}
                      className={cn(
                        "tap-control inline-flex min-h-8 items-center justify-center rounded-[4px] border px-2 font-mono text-2xs font-medium num transition-colors",
                        eResult === "correct"
                          ? "border-positive/50 bg-positive-soft text-positive"
                          : eResult === "wrong"
                            ? "border-negative/50 bg-negative-soft text-negative"
                            : "border-dashed border-line bg-surface-2 text-subtle",
                        i === reviewCursor &&
                          "ring-2 ring-line-strong ring-offset-1 ring-offset-canvas font-bold",
                      )}
                    >
                      {e.question.questionNo}
                    </button>
                  );
                })}
              </div>
            </div>
          );

          if (standaloneEntry) {
            return (
              <div className="mx-auto max-w-4xl space-y-3">
                {reviewCardGrid}
                <PracticeQuestionView
                  key={`rev-${cur.question.id}`}
                  question={qbankQuestionToIR(cur.question, rev)}
                  indexLabel={`第 ${cur.question.questionNo} 题（复盘 ${reviewCursor + 1}/${reviewEntries.length}）`}
                  courseKey={courseKey}
                  sessionAdapter={adapter}
                  showScratchpad={true}
                  scratchpadTargetId={sessionInkTargetId}
                  customScratchpadStorage={scratchpadStorage}
                  hideSharedMaterial={true}
                  hideDefaultAnalysis
                  hideDefaultErrorTagLink
                  postSubmitExtra={
                    rev ? (
                      <QbankAnalysisCard
                        bankKey={bankKey}
                        revealed={rev}
                        hasReferenceAccuracy={hasRefAcc}
                        notesHeading={notesHeading}
                      />
                    ) : null
                  }
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={reviewCursor <= 0}
                    onClick={() => onChangeCursor(Math.max(0, reviewCursor - 1))}
                    className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-surface px-4 py-2 text-xs font-semibold text-ink disabled:opacity-40"
                  >
                    <ArrowLeft className="size-3.5" aria-hidden />
                    上一题
                  </button>
                  <button
                    type="button"
                    disabled={reviewCursor >= reviewEntries.length - 1}
                    onClick={() =>
                      onChangeCursor(
                        Math.min(reviewEntries.length - 1, reviewCursor + 1),
                      )
                    }
                    className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink disabled:opacity-40"
                  >
                    下一题
                    <ArrowRight className="size-3.5" aria-hidden />
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
              <aside
                className={cn(
                  "min-w-0 lg:sticky lg:top-[calc(var(--sticky-chrome-h,56px)+1rem)] lg:max-h-[calc(100dvh-var(--sticky-chrome-h,56px)-2rem)] lg:overflow-y-auto",
                  wideMaterialPane ? "lg:col-span-7" : "lg:col-span-5",
                )}
              >
                <section className="riso-sheet relative space-y-3 p-4">
                  <LazyQuestionScratchpad
                    questionId={sessionInkTargetId}
                    courseKey={courseKey}
                    editing={scratchpadOpen}
                    onExit={() => setScratchpadOpen(false)}
                    customStorage={scratchpadStorage}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-ink">
                      {cur.material.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {cur.material.blocks.some((b) => b.type === "table") ? (
                        <button
                          type="button"
                          onClick={onToggleWideMaterialPane}
                          aria-pressed={wideMaterialPane}
                          className="hidden items-center gap-1 rounded-control border border-line bg-surface px-2 py-0.5 text-2xs font-medium text-muted hover:border-line-strong hover:text-ink lg:inline-flex"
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
                      {curDurationSec !== null ? (
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 font-mono text-2xs num",
                            isOverBudget
                              ? "border-negative/40 bg-negative-soft font-semibold text-negative"
                              : "border-line bg-surface-2 text-muted",
                          )}
                        >
                          本题用时 {curDurationSec}s
                          {isOverBudget ? ` · 超 ${speedBudgetSec}s 预算` : ""}
                        </span>
                      ) : null}
                      <LazyQuestionScratchpadButton
                        questionId={sessionInkTargetId}
                        courseKey={courseKey}
                        editing={scratchpadOpen}
                        onToggle={() => setScratchpadOpen((v) => !v)}
                        customStorage={scratchpadStorage}
                      />
                    </div>
                  </div>
                  <QbankMaterialBlocks
                    bankKey={bankKey}
                    blocks={cur.material.blocks}
                    locators={rev?.materialLocators}
                    highlightEnabled={Boolean(locatorHighlights[cur.question.id])}
                  />
                </section>
              </aside>
              <div
                className={cn(
                  "min-w-0 space-y-3",
                  wideMaterialPane ? "lg:col-span-5" : "lg:col-span-7",
                )}
              >
                {reviewCardGrid}
                <PracticeQuestionView
                  key={`rev-${cur.question.id}`}
                  question={qbankQuestionToIR(cur.question, rev)}
                  indexLabel={`第 ${cur.question.questionNo} 题（复盘 ${reviewCursor + 1}/${reviewEntries.length}）`}
                  courseKey={courseKey}
                  sessionAdapter={adapter}
                  showScratchpad={false}
                  hideDefaultAnalysis
                  hideDefaultErrorTagLink
                  postSubmitExtra={
                    rev ? (
                      <QbankAnalysisCard
                        bankKey={bankKey}
                        revealed={rev}
                        hasReferenceAccuracy={hasRefAcc}
                        notesHeading={notesHeading}
                        locatorHighlighted={Boolean(
                          locatorHighlights[cur.question.id],
                        )}
                        locatorMatchKind={
                          analyzeMaterialLocatorMatches(
                            cur.material.blocks,
                            rev.materialLocators,
                          ).kind
                        }
                        onToggleLocatorHighlight={() =>
                          onToggleLocatorHighlight(cur.question.id)
                        }
                      />
                    ) : null
                  }
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={reviewCursor <= 0}
                    onClick={() => onChangeCursor(Math.max(0, reviewCursor - 1))}
                    className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-surface px-4 py-2 text-xs font-semibold text-ink disabled:opacity-40"
                  >
                    <ArrowLeft className="size-3.5" aria-hidden />
                    上一题
                  </button>
                  <button
                    type="button"
                    disabled={reviewCursor >= reviewEntries.length - 1}
                    onClick={() =>
                      onChangeCursor(
                        Math.min(reviewEntries.length - 1, reviewCursor + 1),
                      )
                    }
                    className="riso-pill tap-control inline-flex min-h-10 items-center gap-1.5 bg-riso-butter px-4 py-2 text-xs font-bold text-riso-ink disabled:opacity-40"
                  >
                    下一题
                    <ArrowRight className="size-3.5" aria-hidden />
                  </button>
                </div>
              </div>
            </div>
          );
        })()
      )}
    </div>
  );
}
