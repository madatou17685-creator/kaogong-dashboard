"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  FileDiff,
  PenLine,
  RotateCcw,
} from "lucide-react";
import type {
  ShenlunAiFeedbackRecord,
  ShenlunAiFeedbackStyle,
  ShenlunAttemptRecord,
  ShenlunReviewItemKind,
  ShenlunReviewRecord,
  ShenlunReviewStatus,
  ShenlunUnifiedErrorCause,
} from "@kg/db";
import type { ShenlunUnifiedQuestionProjection } from "@/lib/shenlun2-types";
import {
  estimatePointCoverageClue,
  type SmallPointClue,
} from "@/lib/shenlun-small-checks";
import { AiFeedbackCard } from "@/components/shenlun/workspace/ai-feedback-card";
import { RevisionDiffPanel } from "@/components/shenlun/workspace/revision-diff-panel";
import { buildReferenceTabLabels } from "@/components/shenlun/workspace/diagnosis-panel-meta";
import { DiagnosisReferenceViewer } from "@/components/shenlun/workspace/diagnosis-reference-viewer";
import { DiagnosisChecklistCard } from "@/components/shenlun/workspace/diagnosis-checklist-card";
import { cn } from "@/lib/cn";

export function DiagnosisPanel({
  question,
  attempts,
  selectedAttempt,
  reviews,
  aiFeedback,
  initialShowDiff = false,
  onSelectAttempt,
  onUpsertReview,
  onBatchUpsertReviews,
  onSaveAiFeedback,
  onDeleteAiFeedback,
  onLocateParagraph,
  onStartRevision,
}: {
  question: ShenlunUnifiedQuestionProjection;
  attempts: readonly ShenlunAttemptRecord[];
  selectedAttempt: ShenlunAttemptRecord;
  reviews: readonly ShenlunReviewRecord[];
  aiFeedback: ShenlunAiFeedbackRecord | null;
  initialShowDiff?: boolean;
  onSelectAttempt: (id: string) => void;
  onUpsertReview: (input: {
    attemptId: string;
    itemKind: ShenlunReviewItemKind;
    itemId: string;
    status: ShenlunReviewStatus;
    errorCauses?: ShenlunUnifiedErrorCause[];
    note?: string | null;
  }) => Promise<void>;
  onBatchUpsertReviews: (
    attemptId: string,
    items: ReadonlyArray<{
      itemKind: ShenlunReviewItemKind;
      itemId: string;
      status: ShenlunReviewStatus;
      errorCauses?: readonly ShenlunUnifiedErrorCause[];
      note?: string | null;
    }>,
  ) => Promise<boolean>;
  onSaveAiFeedback: (payload: {
    attemptId: string;
    style: ShenlunAiFeedbackStyle;
    rawText: string;
    estimatedScore: number | null;
    tier: string | null;
    summary: string | null;
    topActions: string[];
    parsedJson: string | null;
  }) => Promise<ShenlunAiFeedbackRecord | null>;
  onDeleteAiFeedback: (attemptId: string) => Promise<void>;
  onLocateParagraph: (paragraphId: string) => void;
  onStartRevision: (mode: "revision" | "retest") => void;
}) {
  const [showDiff, setShowDiff] = useState(initialShowDiff);
  const [prevAutoOpen, setPrevAutoOpen] = useState(initialShowDiff);
  if (prevAutoOpen !== initialShowDiff) {
    setPrevAutoOpen(initialShowDiff);
    if (initialShowDiff && attempts.length > 1) {
      setShowDiff(true);
    }
  }
  const [showSmallNote, setShowSmallNote] = useState(true);

  const reviewMap = useMemo(() => {
    const map = new Map<string, ShenlunReviewRecord>();
    for (const r of reviews) {
      map.set(`${r.itemKind}:${r.itemId}`, r);
    }
    return map;
  }, [reviews]);

  const refTabLabels = useMemo(
    () => buildReferenceTabLabels(question.references),
    [question.references],
  );

  const refOrgById = useMemo(() => {
    const map = new Map<string, string>();
    question.references.forEach((r, idx) => {
      map.set(r.referenceId, refTabLabels[idx] ?? `参考 ${idx + 1}`);
    });
    return map;
  }, [question.references, refTabLabels]);

  const anchorsByPoint = useMemo(() => {
    const map = new Map<
      string,
      Array<{ referenceId: string; orgLabel: string; quote: string; note?: string }>
    >();
    if (!question.methodModel) return map;
    for (const anchor of question.methodModel.model.referenceAnchors) {
      const list = map.get(anchor.pointId) ?? [];
      list.push({
        referenceId: anchor.referenceId,
        orgLabel: refOrgById.get(anchor.referenceId) ?? anchor.referenceId,
        quote: anchor.quote,
        note: anchor.note,
      });
      map.set(anchor.pointId, list);
    }
    return map;
  }, [question.methodModel, refOrgById]);

  const cluesByPointId = useMemo(() => {
    const map = new Map<string, SmallPointClue>();
    if (question.isEssay || selectedAttempt.answerText.trim().length === 0) {
      return map;
    }
    for (const point of question.points) {
      const pointAnchors = anchorsByPoint.get(point.pointId) ?? [];
      map.set(
        point.pointId,
        estimatePointCoverageClue(
          selectedAttempt.answerText,
          point.label,
          pointAnchors.map((a) => a.quote),
        ),
      );
    }
    return map;
  }, [
    anchorsByPoint,
    question.isEssay,
    question.points,
    selectedAttempt.answerText,
  ]);

  const reviewProgress = useMemo(() => {
    const total = question.isEssay
      ? question.essayCriteria.length
      : question.points.length;
    let done = 0;
    let covered = 0;
    let partial = 0;
    let missed = 0;
    if (question.isEssay) {
      for (const c of question.essayCriteria) {
        const st = reviewMap.get(`essay_criterion:${c.criterionId}`)?.status;
        if (st) {
          done += 1;
          if (st === "strong") covered += 1;
          else if (st === "adequate") partial += 1;
          else missed += 1;
        }
      }
    } else {
      for (const p of question.points) {
        const st = reviewMap.get(`point:${p.pointId}`)?.status;
        if (st) {
          done += 1;
          if (st === "covered") covered += 1;
          else if (st === "partial") partial += 1;
          else missed += 1;
        }
      }
    }
    return { total, done, covered, partial, missed };
  }, [question.essayCriteria, question.isEssay, question.points, reviewMap]);

  const previousAttempt = useMemo(() => {
    const idx = attempts.findIndex((a) => a.id === selectedAttempt.id);
    if (idx < 0 || idx >= attempts.length - 1) return null;
    return attempts[idx + 1] ?? null;
  }, [attempts, selectedAttempt.id]);

  const smallShapes = !question.isEssay
    ? (question.methodModel?.model.shapes ?? [])
    : [];
  const smallTraps = !question.isEssay
    ? (question.methodModel?.model.commonTraps ?? [])
    : [];
  const nextQuestions = !question.isEssay
    ? (question.methodModel?.model.nextQuestions ?? [])
    : [];

  return (
    <div data-shenlun-diagnosis className="space-y-4 pb-6">
      {/* 稿次切换与 Diff / 二稿精修入口 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface-2 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {attempts.map((a, idx) => {
            const label =
              a.mode === "revision"
                ? `精修稿`
                : a.mode === "retest"
                  ? `闭卷稿`
                  : `初稿`;
            const versionNo = attempts.length - idx;
            const active = a.id === selectedAttempt.id;
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => onSelectAttempt(a.id)}
                className={cn(
                  "rounded-control border px-2 py-1 text-2xs font-medium transition-colors motion-reduce:transition-none",
                  active
                    ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                第 {versionNo} 稿 · {label}
                {a.inputMedium === "paper" ? `（纸笔 ${a.charCount}字）` : `（${a.charCount}字）`}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {attempts.length > 1 && (
            <button
              type="button"
              data-shenlun-diff-toggle
              onClick={() => setShowDiff((v) => !v)}
              className={cn(
                "inline-flex items-center gap-1 rounded-control border px-2.5 py-1 text-2xs font-medium",
                showDiff
                  ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <FileDiff className="size-3" />
              {showDiff ? "收起 Diff" : "多稿对比 Diff"}
            </button>
          )}
          <button
            type="button"
            data-shenlun-start-revision
            onClick={() => onStartRevision("revision")}
            className="riso-pill inline-flex items-center gap-1 bg-riso-butter px-2.5 py-1 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
          >
            <PenLine className="size-3" />
            二稿精修
          </button>
          <button
            type="button"
            onClick={() => onStartRevision("retest")}
            className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-2xs text-muted hover:text-ink"
          >
            <RotateCcw className="size-3" />
            闭卷重写
          </button>
        </div>
      </div>

      {showDiff && attempts.length > 1 && (
        <RevisionDiffPanel
          attempts={attempts}
          initialBeforeId={previousAttempt?.id ?? attempts[1]!.id}
          initialAfterId={selectedAttempt.id}
          wordLimitMax={question.wordLimit?.max ?? null}
        />
      )}

      {/* 1. 置顶外部 AI 零成本闭环精批卡 */}
      <AiFeedbackCard
        question={question}
        selectedAttempt={selectedAttempt}
        savedFeedback={aiFeedback}
        onSaveAiFeedback={onSaveAiFeedback}
        onDeleteAiFeedback={onDeleteAiFeedback}
        onBatchBackfillReviews={onBatchUpsertReviews}
      />

      {/* 2. 置顶逐点自评与统一错因档案清单 */}
      <DiagnosisChecklistCard
        question={question}
        attemptId={selectedAttempt.id}
        reviewMap={reviewMap}
        reviewProgress={reviewProgress}
        anchorsByPoint={anchorsByPoint}
        cluesByPointId={cluesByPointId}
        onUpsertReview={onUpsertReview}
        onBatchUpsertReviews={onBatchUpsertReviews}
        onLocateParagraph={onLocateParagraph}
      />

      {/* 3. 多版参考答案对照 */}
      <DiagnosisReferenceViewer
        references={question.references}
        refTabLabels={refTabLabels}
      />

      {/* 4. 我的当稿作答原文 */}
      <section className="space-y-2 rounded-card border border-line bg-surface p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-ink">
            我的作答{" "}
            <span className="ml-1 font-normal text-subtle num">
              {selectedAttempt.inputMedium === "paper"
                ? `纸笔作答 · ${selectedAttempt.charCount} 字`
                : `${selectedAttempt.charCount} 字 / ${selectedAttempt.gridCells} 格`}
            </span>
          </h3>
        </div>
        {selectedAttempt.answerText.trim().length > 0 ? (
          <p className="whitespace-pre-wrap text-[13.5px] leading-7 text-ink/90">
            {selectedAttempt.answerText}
          </p>
        ) : (
          <p className="text-xs text-subtle">
            （纸笔手写提交，未录入电子稿；可对照上方参考答案与自评清单逐点打标）
          </p>
        )}
      </section>

      {question.isEssay && (question.essayDrill || question.answerNote) && (
        <section className="space-y-2.5 rounded-card border border-line bg-surface p-3.5">
          <h3 className="text-xs font-semibold text-ink">
            立意与结构解剖
            {question.essayDrill && (
              <span className="ml-2 font-normal text-subtle">
                {question.essayDrill.themeType}
              </span>
            )}
          </h3>
          {question.essayDrill && (
            <div className="space-y-1.5 rounded-control border border-line bg-surface-2 p-2.5 text-xs leading-6">
              <p>
                <strong className="text-ink">参考标题：</strong>
                <span className="text-muted">
                  {question.essayDrill.referenceTitle}
                </span>
              </p>
              <p>
                <strong className="text-ink">总论点：</strong>
                <span className="text-muted">
                  {question.essayDrill.referenceThesis}
                </span>
              </p>
              <ol className="list-decimal space-y-1 pl-4 text-muted">
                {[
                  ...question.essayDrill.referencePoints,
                  ...(question.essayDrill.extraReferencePoints ?? []),
                ].map((pt) => (
                  <li key={pt.text}>{pt.text}</li>
                ))}
              </ol>
              {question.essayDrill.note && (
                <p className="text-2xs text-subtle">
                  {question.essayDrill.note}
                </p>
              )}
            </div>
          )}
          {question.answerNote && (
            <div className="whitespace-pre-wrap text-xs leading-6 text-muted">
              {question.answerNote}
            </div>
          )}
        </section>
      )}

      {!question.isEssay &&
        (question.answerNote ||
          smallShapes.length > 0 ||
          smallTraps.length > 0) && (
          <section
            data-shenlun-small-answernote
            className="space-y-2.5 rounded-card border border-line bg-surface p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-ink">
                小题解题思路与名师结构对照
              </h3>
              <button
                type="button"
                onClick={() => setShowSmallNote((v) => !v)}
                className="inline-flex items-center gap-1 text-2xs text-subtle hover:text-ink"
              >
                {showSmallNote ? (
                  <>
                    <ChevronDown className="size-3.5" />
                    收起
                  </>
                ) : (
                  <>
                    <ChevronRight className="size-3.5" />
                    展开
                  </>
                )}
              </button>
            </div>

            {showSmallNote && (
              <div className="space-y-3">
                {question.answerNote && (
                  <div className="whitespace-pre-wrap rounded-control border border-line bg-surface-2 p-2.5 text-xs leading-6 text-muted">
                    {question.answerNote}
                  </div>
                )}

                {smallShapes.length > 0 && (
                  <div
                    className={cn(
                      "grid gap-2.5",
                      smallShapes.length > 1 ? "md:grid-cols-2" : "grid-cols-1",
                    )}
                  >
                    {smallShapes.map((shape) => (
                      <div
                        key={shape.version}
                        className="space-y-1.5 rounded-control border border-line bg-surface-2 p-2.5 text-2xs leading-5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-ink">
                            {shape.label}
                          </span>
                          <span className="font-mono text-subtle num">
                            {shape.wordCount} 字参考
                          </span>
                        </div>
                        <p className="text-ink/90">{shape.structure}</p>
                        <p className="rounded-control bg-surface px-2 py-1 text-muted">
                          句式：{shape.sentencePattern}
                        </p>
                        <p className="text-positive">适用：{shape.bestFor}</p>
                        <p className="text-warning">风险：{shape.risk}</p>
                      </div>
                    ))}
                  </div>
                )}

                {smallTraps.length > 0 && (
                  <div className="rounded-control border border-negative/25 bg-negative/5 p-2.5 text-2xs">
                    <p className="font-semibold text-negative">
                      本题高频失分陷阱：
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted">
                      {smallTraps.map((trap) => (
                        <li key={trap}>{trap}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

      {nextQuestions.length > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface-2 px-3.5 py-2.5 text-2xs">
          <span className="font-medium text-ink">同题型趁热迁移练：</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {nextQuestions.map((nq) => (
              <Link
                key={nq}
                href={`/shenlun/q/${nq}`}
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-ink hover:border-line-strong hover:bg-riso-butter hover:text-riso-ink"
              >
                {question.nextQuestionTitles?.[nq] ?? nq}
                <ArrowRight className="size-3" />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
