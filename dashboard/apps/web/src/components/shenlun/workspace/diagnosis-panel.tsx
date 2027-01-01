"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileDiff,
  PenLine,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { analyzeEssayDraftYuanDong } from "@/lib/shenlun-yuandong-engine";
import type {
  ShenlunAiFeedbackRecord,
  ShenlunAiFeedbackStyle,
  ShenlunAttemptRecord,
  ShenlunReviewItemKind,
  ShenlunReviewRecord,
  ShenlunReviewStatus,
  ShenlunUnifiedErrorCause,
} from "@kg/db";
import {
  SHENLUN_ERROR_CAUSE_META,
  formatShenlunDuration,
  getShenlunErrorCausesForScope,
  type ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import {
  extractPointMatchDetails,
  runShenlunSmallChecks,
  type PointMatchDetail,
  type SmallPointClue,
} from "@/lib/shenlun-small-checks";
import {
  computeSingleQuestionBudgetMin,
  formatPacingComparison,
} from "@/lib/shenlun-pacing";
import { computeRevisionEvolution } from "@/lib/shenlun2-diff";
import { AiFeedbackCard } from "@/components/shenlun/workspace/ai-feedback-card";
import { RevisionDiffPanel } from "@/components/shenlun/workspace/revision-diff-panel";
import { RevisionEvolutionCard } from "@/components/shenlun/workspace/revision-evolution-card";
import {
  buildReferenceTabLabels,
  computeHonestPointConsensus,
} from "@/components/shenlun/workspace/diagnosis-panel-meta";
import {
  DiagnosisReferenceViewer,
  sanitizeReferenceDisplayLabels,
} from "@/components/shenlun/workspace/diagnosis-reference-viewer";
import { DiagnosisChecklistCard } from "@/components/shenlun/workspace/diagnosis-checklist-card";
import { cn } from "@/lib/cn";

export function DiagnosisPanel({
  question,
  attempts,
  selectedAttempt,
  reviews,
  reviewsByAttempt = {},
  aiFeedback,
  aiFeedbackByAttempt = {},
  initialShowDiff = false,
  onSelectAttempt,
  onUpsertReview,
  onBatchUpsertReviews,
  onSaveAiFeedback,
  onDeleteAiFeedback,
  onLocateParagraph,
  onStartRevision,
  onDeleteAttempt,
}: {
  question: ShenlunUnifiedQuestionProjection;
  attempts: readonly ShenlunAttemptRecord[];
  selectedAttempt: ShenlunAttemptRecord;
  reviews: readonly ShenlunReviewRecord[];
  reviewsByAttempt?: Readonly<Record<string, readonly ShenlunReviewRecord[]>>;
  aiFeedback: ShenlunAiFeedbackRecord | null;
  aiFeedbackByAttempt?: Readonly<Record<string, ShenlunAiFeedbackRecord>>;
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
  onDeleteAttempt?: (attemptId: string) => Promise<boolean>;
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
    () =>
      sanitizeReferenceDisplayLabels(
        buildReferenceTabLabels(question.references, question.paperId),
      ),
    [question.paperId, question.references],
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

  const matchDetailsByPointId = useMemo(() => {
    const map = new Map<string, PointMatchDetail>();
    if (question.isEssay || selectedAttempt.answerText.trim().length === 0) {
      return map;
    }
    for (const point of question.points) {
      const pointAnchors = anchorsByPoint.get(point.pointId) ?? [];
      map.set(
        point.pointId,
        extractPointMatchDetails(
          selectedAttempt.answerText,
          point.pointId,
          point.label,
          pointAnchors.map((a) => a.quote),
          { questionType: question.questionType, prompt: question.prompt },
        ),
      );
    }
    return map;
  }, [
    anchorsByPoint,
    question.isEssay,
    question.points,
    question.prompt,
    question.questionType,
    selectedAttempt.answerText,
  ]);

  const cluesByPointId = useMemo(() => {
    const map = new Map<string, SmallPointClue>();
    for (const [pid, detail] of matchDetailsByPointId.entries()) {
      map.set(pid, detail.clue);
    }
    return map;
  }, [matchDetailsByPointId]);

  const [focusedPointId, setFocusedPointId] = useState<string | null>(null);
  const smallQuickCauses = useMemo(() => getShenlunErrorCausesForScope(false), []);

  const highlightedAnswerNodes = useMemo(() => {
    const text = selectedAttempt.answerText;
    if (!text.trim() || question.isEssay) return null;

    // 收集所有命中区间（选中要点时着重标该要点，否则标所有疑似命中要点）
    const spans: Array<{ start: number; end: number; focused: boolean }> = [];
    for (const [pid, detail] of matchDetailsByPointId.entries()) {
      const isFocused = focusedPointId !== null && pid === focusedPointId;
      if (focusedPointId !== null && !isFocused) continue;
      for (const sp of detail.spans) {
        spans.push({ start: sp.start, end: sp.end, focused: isFocused });
      }
    }
    if (spans.length === 0) return text;
    spans.sort((a, b) => a.start - b.start || b.end - a.end);
    const merged: Array<{ start: number; end: number; focused: boolean }> = [];
    for (const sp of spans) {
      const last = merged[merged.length - 1];
      if (!last || sp.start > last.end) {
        merged.push({ ...sp });
      } else {
        if (sp.end > last.end) last.end = sp.end;
        if (sp.focused) last.focused = true;
      }
    }
    const nodes: React.ReactNode[] = [];
    let cursor = 0;
    for (const sp of merged) {
      if (sp.start > cursor) {
        nodes.push(text.slice(cursor, sp.start));
      }
      nodes.push(
        <mark
          key={`${sp.start}-${sp.end}`}
          className={cn(
            "rounded-sm px-0.5 text-ink",
            sp.focused
              ? "bg-riso-butter ring-1 ring-line-strong font-medium"
              : "bg-positive/20",
          )}
        >
          {text.slice(sp.start, sp.end)}
        </mark>,
      );
      cursor = sp.end;
    }
    if (cursor < text.length) {
      nodes.push(text.slice(cursor));
    }
    return nodes;
  }, [focusedPointId, matchDetailsByPointId, question.isEssay, selectedAttempt.answerText]);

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

  const previousMissedTargets = useMemo(() => {
    if (!previousAttempt) return [];
    const prevReviews = reviewsByAttempt[previousAttempt.id] ?? [];
    const weakIds = new Set(
      prevReviews
        .filter(
          (r) =>
            r.status === "missed" ||
            r.status === "partial" ||
            r.status === "needs-work",
        )
        .map((r) => r.itemId),
    );
    if (weakIds.size === 0) return [];
    if (question.isEssay) {
      return question.essayCriteria
        .filter((c) => weakIds.has(c.criterionId))
        .map((c) => c.label);
    }
    return question.points
      .filter((p) => weakIds.has(p.pointId))
      .map((p) => p.label);
  }, [previousAttempt, question.essayCriteria, question.isEssay, question.points, reviewsByAttempt]);

  const revisionEvolution = useMemo(() => {
    if (!previousAttempt) return null;
    const totalItems = question.isEssay
      ? question.essayCriteria.length
      : question.points.length;
    const beforeReviews = reviewsByAttempt[previousAttempt.id] ?? [];
    const afterReviews = reviewsByAttempt[selectedAttempt.id] ?? reviews;
    let beforeClueHitCount: number | null = null;
    let afterClueHitCount: number | null = null;
    if (!question.isEssay && totalItems > 0) {
      const countClue = (text: string) =>
        question.points.filter((pt) => {
          const pointAnchors = anchorsByPoint.get(pt.pointId) ?? [];
          const d = extractPointMatchDetails(
            text,
            pt.pointId,
            pt.label,
            pointAnchors.map((a) => a.quote),
            { questionType: question.questionType, prompt: question.prompt },
          );
          return d.clue === "likely-covered";
        }).length;
      if (previousAttempt.answerText.trim() && selectedAttempt.answerText.trim()) {
        beforeClueHitCount = countClue(previousAttempt.answerText);
        afterClueHitCount = countClue(selectedAttempt.answerText);
      }
    }
    return computeRevisionEvolution({
      beforeAttempt: previousAttempt,
      afterAttempt: selectedAttempt,
      wordLimitMax: question.wordLimit?.max ?? null,
      totalItems,
      beforeReviewed: beforeReviews,
      afterReviewed: afterReviews,
      beforeClueHitCount,
      afterClueHitCount,
      beforeAiScore: aiFeedbackByAttempt[previousAttempt.id]?.estimatedScore ?? null,
      afterAiScore:
        aiFeedbackByAttempt[selectedAttempt.id]?.estimatedScore ??
        aiFeedback?.estimatedScore ??
        null,
    });
  }, [
    aiFeedback?.estimatedScore,
    aiFeedbackByAttempt,
    anchorsByPoint,
    previousAttempt,
    question.essayCriteria.length,
    question.isEssay,
    question.points,
    question.prompt,
    question.questionType,
    question.wordLimit?.max,
    reviews,
    reviewsByAttempt,
    selectedAttempt,
  ]);

  const smallShapes = !question.isEssay
    ? (question.methodModel?.model.shapes ?? [])
    : [];
  const smallTraps = !question.isEssay
    ? (question.methodModel?.model.commonTraps ?? [])
    : [];
  const nextQuestions = !question.isEssay
    ? (question.methodModel?.model.nextQuestions ?? [])
    : [];

  const essayDiagnosis = useMemo(() => {
    if (!question.isEssay) return null;
    const kws: string[] = [];
    if (question.essayDrill?.keywords.a) kws.push(question.essayDrill.keywords.a);
    if (question.essayDrill?.keywords.b) kws.push(question.essayDrill.keywords.b);
    if (question.essayDrill?.keywords.c) kws.push(question.essayDrill.keywords.c);
    return analyzeEssayDraftYuanDong({
      answerText: selectedAttempt.answerText,
      wordLimit: question.wordLimit,
      keywords: kws,
      genre: question.essayDrill?.genre ?? null,
      province: question.province,
      paperId: question.paperId,
    });
  }, [
    question.essayDrill,
    question.isEssay,
    question.paperId,
    question.province,
    question.wordLimit,
    selectedAttempt.answerText,
  ]);

  const smallHardWarnings = useMemo(() => {
    if (question.isEssay || selectedAttempt.answerText.trim().length === 0) {
      return [];
    }
    return runShenlunSmallChecks({
      answerText: selectedAttempt.answerText,
      gridCells: selectedAttempt.gridCells || selectedAttempt.charCount,
      wordLimitMax: question.wordLimit?.max ?? null,
      wordLimitLabel: question.wordLimit?.label ?? null,
      questionType: question.questionType,
      isShortReview: question.isShortReview,
      prompt: question.prompt,
      requirements: question.requirements,
      checks: question.methodModel?.model.checks ?? null,
    }).filter((c) => c.level === "warn");
  }, [question, selectedAttempt.answerText, selectedAttempt.charCount, selectedAttempt.gridCells]);

  const pacingBadge = useMemo(() => {
    const budgetMin = computeSingleQuestionBudgetMin({
      isEssay: question.isEssay,
      isShortReview: question.isShortReview,
      questionType: question.questionType,
      maxScore: question.maxScore,
    });
    return formatPacingComparison(selectedAttempt.elapsedSec, budgetMin);
  }, [
    question.isEssay,
    question.isShortReview,
    question.maxScore,
    question.questionType,
    selectedAttempt.elapsedSec,
  ]);

  const [showDetailedChecklist, setShowDetailedChecklist] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingAttempt, setDeletingAttempt] = useState(false);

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
                {a.inputMedium === "paper" ? `（纸笔 ${a.charCount}字` : `（${a.charCount}字`}
                {a.elapsedSec > 0 ? ` · ${formatShenlunDuration(a.elapsedSec)}` : ""}）
              </button>
            );
          })}
          {pacingBadge ? (
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-2xs font-medium num",
                pacingBadge.tone === "warn"
                  ? "border-warning/50 bg-warning/15 text-warning"
                  : pacingBadge.tone === "fast"
                    ? "border-positive/40 bg-positive/10 text-positive"
                    : "border-line bg-surface text-muted",
              )}
            >
              {pacingBadge.label}
            </span>
          ) : null}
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
          {onDeleteAttempt &&
            (confirmDeleteId === selectedAttempt.id ? (
              <div className="inline-flex items-center gap-1 rounded-control border border-negative/40 bg-negative/10 px-2 py-0.5 text-2xs">
                <span className="text-negative">确认作废此稿？</span>
                <button
                  type="button"
                  disabled={deletingAttempt}
                  onClick={async () => {
                    setDeletingAttempt(true);
                    try {
                      await onDeleteAttempt(selectedAttempt.id);
                    } finally {
                      setDeletingAttempt(false);
                      setConfirmDeleteId(null);
                    }
                  }}
                  className="tap-compact rounded-control bg-negative px-1.5 py-0.5 text-accent-ink disabled:opacity-50"
                >
                  {deletingAttempt ? "删除中…" : "确认作废"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="tap-compact px-1 text-muted hover:text-ink"
                >
                  取消
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-shenlun-delete-attempt
                onClick={() => setConfirmDeleteId(selectedAttempt.id)}
                className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2 py-1 text-2xs text-subtle hover:border-negative/40 hover:text-negative"
                title="作废并删除当前选中的作答记录（从进度和待自批统计中剔除）"
              >
                <Trash2 className="size-3" aria-hidden />
                作废此稿
              </button>
            ))}
        </div>
      </div>

      {revisionEvolution && (
        <RevisionEvolutionCard evolution={revisionEvolution} />
      )}

      {showDiff && attempts.length > 1 && (
        <RevisionDiffPanel
          attempts={attempts}
          initialBeforeId={previousAttempt?.id ?? attempts[1]!.id}
          initialAfterId={selectedAttempt.id}
          wordLimitMax={question.wordLimit?.max ?? null}
        />
      )}

      {/* 0. 极简 10 秒快评 / 袁东四档与白鹭病文体检 */}
      {question.isEssay && essayDiagnosis ? (
        <section className="riso-sheet space-y-3 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-ink">
                大作文形式与结构即时体检（非内容定档）
              </h3>
              <p className="text-2xs text-mark font-medium">
                {essayDiagnosis.estimatedTierHint}
              </p>
            </div>
            <span className="num font-mono text-2xs text-subtle">
              正文 {essayDiagnosis.bodyParagraphCount} 段 · {essayDiagnosis.totalChars} 字
            </span>
          </div>

          {essayDiagnosis.paragraphs.length > 0 ? (
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {essayDiagnosis.paragraphs.map((p) => (
                <div
                  key={p.index}
                  className={cn(
                    "min-w-0 rounded-control border px-2 py-1.5 text-2xs",
                    p.status === "ok"
                      ? "border-positive/35 bg-positive/8"
                      : p.status === "short"
                        ? "border-warning/40 bg-warning/10"
                        : "border-negative/35 bg-negative/8",
                  )}
                >
                  <div className="flex items-center justify-between gap-1.5 font-semibold text-ink">
                    <span className="whitespace-nowrap">{p.role}</span>
                    <span className="num shrink-0 whitespace-nowrap font-mono">
                      {p.charCount}字
                    </span>
                  </div>
                  <p className="truncate whitespace-nowrap text-subtle">
                    参考 {p.targetMin}–{p.targetMax}
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          {/* 袁东四维关键词防跑题矩阵（标题 / 开头 / 主体段 / 结尾） */}
          {essayDiagnosis.keywordHits.length > 0 ? (
            <div className="space-y-1.5 rounded-control border border-line bg-surface-2/50 p-2.5">
              <p className="text-2xs font-bold text-ink">
                防跑题关键词四维分布矩阵（标题 · 开头 · 主体段 · 结尾）
              </p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {essayDiagnosis.keywordHits.map((kh) => (
                  <div
                    key={kh.keyword}
                    className="flex items-center justify-between gap-2 rounded-control border border-line bg-surface px-2.5 py-1.5 text-2xs"
                  >
                    <span className="font-bold text-ink">「{kh.keyword}」</span>
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 font-medium",
                          kh.inTitle
                            ? "bg-positive/15 text-positive"
                            : "bg-negative/12 text-negative",
                        )}
                      >
                        标题{kh.inTitle ? "✓" : "✗"}
                      </span>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 font-medium",
                          kh.inOpening
                            ? "bg-positive/15 text-positive"
                            : "bg-warning/15 text-warning",
                        )}
                      >
                        开头{kh.inOpening ? "✓" : "✗"}
                      </span>
                      <span
                        className={cn(
                          "num rounded px-1.5 py-0.5 font-medium",
                          kh.inBodyCount > 0
                            ? "bg-positive/15 text-positive"
                            : "bg-warning/15 text-warning",
                        )}
                      >
                        主体×{kh.inBodyCount}
                      </span>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 font-medium",
                          kh.inEnding
                            ? "bg-positive/15 text-positive"
                            : "bg-warning/15 text-warning",
                        )}
                      >
                        结尾{kh.inEnding ? "✓" : "✗"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="grid gap-1.5 sm:grid-cols-2">
            {essayDiagnosis.checks.map((c) => (
              <div
                key={c.id}
                className="flex items-start gap-1.5 rounded-control border border-line bg-surface-2/50 px-2.5 py-1.5 text-2xs"
              >
                {c.level === "ok" ? (
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-positive" aria-hidden />
                ) : (
                  <AlertTriangle
                    className={cn(
                      "mt-0.5 size-3.5 shrink-0",
                      c.level === "danger" ? "text-negative" : "text-warning",
                    )}
                    aria-hidden
                  />
                )}
                <div>
                  <p className="font-semibold text-ink">{c.label}</p>
                  <p className="text-muted">{c.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : !question.isEssay && question.points.length > 0 ? (
        <section className="riso-sheet space-y-3 p-4 text-xs">
          {smallHardWarnings.length > 0 ? (
            <div
              data-shenlun-postsubmit-warnings
              className="space-y-1.5 rounded-control border-2 border-warning/60 bg-warning/10 p-3 text-2xs"
            >
              <p className="flex items-center gap-1.5 font-bold text-ink">
                <AlertTriangle className="size-3.5 shrink-0 text-warning" aria-hidden />
                交卷硬伤自动复核（发现 {smallHardWarnings.length} 项待修红线，进二稿前优先消除）
              </p>
              <ul className="space-y-1">
                {smallHardWarnings.map((w) => (
                  <li key={w.id} className="leading-5 text-ink">
                    <strong className="text-warning">{w.label}：</strong>
                    <span className="text-muted">{w.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-ink">
                同屏 10 秒快评（左看作答高亮 · 右点采分点打标）
              </h3>
              <p className="text-2xs text-subtle">
                已评 {reviewProgress.done}/{reviewProgress.total}（已中 {reviewProgress.covered} · 漏点 {reviewProgress.missed}）· 点击采分点可联动高亮作答命中词并查看参考锚点
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowDetailedChecklist((v) => !v)}
                className="text-2xs font-medium text-mark hover:underline"
              >
                {showDetailedChecklist ? "收起详细错因表" : "展开详细错因归档"}
              </button>
            </div>
          </div>

          {/* 同屏双栏阅卷区：左=我的作答(命中词高亮)，右=采分点快评列表 */}
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <div className="flex flex-col rounded-control border border-line bg-surface p-3">
              <div className="mb-2 flex items-center justify-between gap-2 border-b border-line pb-1.5 text-2xs">
                <span className="font-semibold text-ink">
                  我的作答（
                  {selectedAttempt.inputMedium === "paper"
                    ? `纸笔 ${selectedAttempt.charCount} 字`
                    : `${selectedAttempt.charCount} 字 / ${selectedAttempt.gridCells} 格`}
                  ）
                </span>
                {focusedPointId ? (
                  <button
                    type="button"
                    onClick={() => setFocusedPointId(null)}
                    className="font-medium text-mark hover:underline"
                  >
                    显示全部命中词
                  </button>
                ) : (
                  <span className="text-subtle">绿底 = 疑似命中词</span>
                )}
              </div>
              {selectedAttempt.answerText.trim().length > 0 ? (
                <p className="max-h-72 overflow-y-auto whitespace-pre-wrap text-[13px] leading-6 text-ink/90">
                  {highlightedAnswerNodes ?? selectedAttempt.answerText}
                </p>
              ) : (
                <p className="py-6 text-center text-2xs text-subtle">
                  纸笔手写提交（未录入电子稿），可直接对照右侧采分点与下方参考答案逐条打标。
                </p>
              )}
            </div>

            <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
              {question.points.map((pt) => {
                const rev = reviewMap.get(`point:${pt.pointId}`);
                const clue = cluesByPointId.get(pt.pointId);
                const detail = matchDetailsByPointId.get(pt.pointId);
                const anchors = anchorsByPoint.get(pt.pointId) ?? [];
                const isFocused = focusedPointId === pt.pointId;
                const isMissed = rev?.status === "missed";
                const isCovered = rev?.status === "covered";
                const isPartial = rev?.status === "partial";
                const anchorPid = pt.materialEvidence[0]?.paragraphId;
                const consensus = computeHonestPointConsensus(
                  pt.referenceIds,
                  question.references,
                  question.paperId,
                );
                return (
                  <div
                    key={pt.pointId}
                    className={cn(
                      "rounded-control border px-2.5 py-2 text-2xs transition-colors",
                      isFocused && "ring-2 ring-line-strong/40",
                      isMissed
                        ? "border-negative/45 bg-negative/10"
                        : isCovered
                          ? "border-positive/45 bg-positive/10"
                          : isPartial
                            ? "border-warning/45 bg-warning/10"
                            : clue === "likely-covered"
                              ? "border-positive/25 bg-surface"
                              : "border-line bg-surface",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setFocusedPointId((cur) =>
                            cur === pt.pointId ? null : pt.pointId,
                          )
                        }
                        className="min-w-0 flex-1 text-left"
                      >
                        <span className="font-medium text-ink">{pt.label}</span>
                        <span
                          title={consensus.badgeTitle
                            .replace(/本地方法示范稿/gu, "方法示范参考")
                            .replace(/原卷\/外部参考/gu, "多版本参考")
                            .replace(/外部参考/gu, "原卷参考")}
                          className={cn(
                            "ml-1.5 inline-block rounded px-1 py-0.5 text-2xs font-medium align-middle",
                            consensus.isMultiSource
                              ? "bg-mark/12 text-mark"
                              : "bg-surface-2 text-subtle",
                          )}
                        >
                          {consensus.compactLabel}
                        </span>
                        {!rev && clue === "likely-covered" ? (
                          <span className="ml-1.5 text-positive">· 疑似命中</span>
                        ) : !rev && clue === "likely-partial" ? (
                          <span className="ml-1.5 text-warning">
                            · {detail?.clueNote ? `部分提及（${detail.clueNote}）` : "部分提及"}
                          </span>
                        ) : !rev && clue === "likely-missed" ? (
                          <span className="ml-1.5 text-negative">· 疑似漏点</span>
                        ) : null}
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        {anchorPid ? (
                          <button
                            type="button"
                            onClick={() => onLocateParagraph(anchorPid)}
                            className="rounded border border-line bg-surface-2 px-1.5 py-0.5 text-2xs text-muted hover:text-ink"
                          >
                            定位
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            const nextStatus: ShenlunReviewStatus = isCovered
                              ? "partial"
                              : isPartial
                                ? "missed"
                                : "covered";
                            const existingCauses = rev?.errorCauses ?? [];
                            void onUpsertReview({
                              attemptId: selectedAttempt.id,
                              itemKind: "point",
                              itemId: pt.pointId,
                              status: nextStatus,
                              errorCauses:
                                nextStatus === "covered"
                                  ? []
                                  : existingCauses,
                              note: rev?.note ?? null,
                            });
                          }}
                          className={cn(
                            "rounded-full px-2 py-0.5 font-semibold",
                            isMissed
                              ? "bg-negative text-accent-ink"
                              : isPartial
                                ? "bg-riso-butter text-riso-ink"
                                : isCovered
                                  ? "bg-positive text-accent-ink"
                                  : "bg-surface-2 text-muted hover:text-ink",
                          )}
                        >
                          {isMissed
                            ? "漏点"
                            : isPartial
                              ? "部分"
                              : isCovered
                                ? "已中"
                                : "标记"}
                        </button>
                      </div>
                    </div>

                    {(isMissed || isPartial) && rev ? (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1 border-t border-line/60 pt-1.5">
                        <span className="text-2xs text-subtle">错因：</span>
                        {smallQuickCauses.map((cause) => {
                          const activeCause = rev.errorCauses.includes(cause);
                          return (
                            <button
                              key={`${pt.pointId}:${cause}`}
                              type="button"
                              aria-pressed={activeCause}
                              onClick={() => {
                                const nextCauses = activeCause
                                  ? rev.errorCauses.filter((c) => c !== cause)
                                  : [...rev.errorCauses, cause];
                                void onUpsertReview({
                                  attemptId: selectedAttempt.id,
                                  itemKind: "point",
                                  itemId: pt.pointId,
                                  status: rev.status,
                                  errorCauses: nextCauses,
                                  note: rev.note ?? null,
                                });
                              }}
                              className={cn(
                                "rounded-control border px-1.5 py-0.5 text-2xs transition-colors motion-reduce:transition-none",
                                activeCause
                                  ? "border-negative/50 bg-negative/15 font-medium text-negative"
                                  : "border-line bg-surface text-subtle hover:text-ink",
                              )}
                            >
                              {SHENLUN_ERROR_CAUSE_META[cause].shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}

                    {isFocused ? (
                      <div className="mt-1.5 space-y-1 border-t border-line/70 pt-1.5 text-muted">
                        {detail && detail.matchedTerms.length > 0 ? (
                          <p className="text-positive">
                            作答命中词：{detail.matchedTerms.join("、")}
                          </p>
                        ) : (
                          <p className="text-warning">
                            作答中未检测到明显字面重合，建议对照下方参考锚点核查或进红笔二稿补写。
                          </p>
                        )}
                        {anchors.slice(0, 2).map((a, idx) => (
                          <p key={idx}>
                            <strong className="text-ink">{a.orgLabel}：</strong>
                            「{a.quote}」
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {reviewProgress.missed > 0 || reviewProgress.partial > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line-strong/30 bg-riso-butter/35 px-3 py-2 text-2xs">
              <span className="font-medium text-riso-ink">
                已标出 {reviewProgress.missed} 处漏点、{reviewProgress.partial} 处部分命中——现在进红笔二稿，系统会自动置顶这些待补要点！
              </span>
              <button
                type="button"
                onClick={() => onStartRevision("revision")}
                className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-butter px-3 py-1 font-bold text-riso-ink hover:bg-riso-coral"
              >
                <PenLine className="size-3" aria-hidden />
                立刻红笔二稿补漏
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* 1. 外部 AI 零成本闭环精批卡（升级为白鹭/袁东双师阅卷口径 + P2-10 二稿对比精批） */}
      <AiFeedbackCard
        question={question}
        selectedAttempt={selectedAttempt}
        previousAttempt={previousAttempt}
        missedPointTargets={previousMissedTargets}
        savedFeedback={aiFeedback}
        onSaveAiFeedback={onSaveAiFeedback}
        onDeleteAiFeedback={onDeleteAiFeedback}
        onBatchBackfillReviews={onBatchUpsertReviews}
      />

      {/* 2. 可选展开：详细逐点自评与 6 类错因归档清单 */}
      {(question.isEssay || showDetailedChecklist) && (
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
      )}

      {/* 3. 多版参考答案对照 */}
      <DiagnosisReferenceViewer
        references={question.references}
        refTabLabels={refTabLabels}
        paperId={question.paperId}
        wordLimitMax={question.wordLimit?.max ?? null}
        wordLimitLabel={question.wordLimit?.label ?? null}
        isEssay={question.isEssay}
      />

      {/* 4. 我的当稿作答原文（小题已在顶部「同屏 10 秒快评」展示高亮作答，避免重复渲染两遍） */}
      {(question.isEssay || question.points.length === 0) && (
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
      )}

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
                小题解题思路与结构对照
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
                            {shape.label
                              .replace(
                                /[（(][^）)]*(?:小马哥|白鹭|袁东|粉笔)[^）)]*[）)]/gu,
                                "",
                              )
                              .trim() || shape.label}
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
                className="tap-control inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-ink hover:border-line-strong hover:bg-riso-butter hover:text-riso-ink"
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
