"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileDiff,
  PenLine,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import type {
  ShenlunAttemptRecord,
  ShenlunReviewItemKind,
  ShenlunReviewRecord,
  ShenlunReviewStatus,
  ShenlunUnifiedErrorCause,
} from "@kg/db";
import type { ShenlunUnifiedQuestionProjection } from "@/lib/shenlun2-types";
import {
  buildShenlunAiGradingPrompt,
  type ShenlunAiPromptStyle,
} from "@/lib/shenlun2-prompt";
import {
  estimatePointCoverageClue,
  type SmallPointClue,
} from "@/lib/shenlun-small-checks";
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
  onSelectAttempt,
  onUpsertReview,
  onLocateParagraph,
  onStartRevision,
}: {
  question: ShenlunUnifiedQuestionProjection;
  attempts: readonly ShenlunAttemptRecord[];
  selectedAttempt: ShenlunAttemptRecord;
  reviews: readonly ShenlunReviewRecord[];
  onSelectAttempt: (id: string) => void;
  onUpsertReview: (input: {
    attemptId: string;
    itemKind: ShenlunReviewItemKind;
    itemId: string;
    status: ShenlunReviewStatus;
    errorCauses?: ShenlunUnifiedErrorCause[];
    note?: string | null;
  }) => Promise<void>;
  onLocateParagraph: (paragraphId: string) => void;
  onStartRevision: (mode: "revision" | "retest") => void;
}) {
  const [copiedStyle, setCopiedStyle] = useState<ShenlunAiPromptStyle | null>(
    null,
  );
  const [showDiff, setShowDiff] = useState(false);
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

  const handleCopyPrompt = (style: ShenlunAiPromptStyle) => {
    let outlineSummary: string | null = null;
    if (selectedAttempt.scaffoldJson) {
      try {
        const parsed = JSON.parse(selectedAttempt.scaffoldJson) as {
          audit?: {
            scope?: string;
            object?: string;
            questionType?: string;
            form?: string;
          };
          essayOutline?: {
            themeType?: string;
            title?: string;
            thesis?: string;
            points?: string[];
            materialBasis?: string;
          };
        };
        const parts: string[] = [];
        if (parsed.essayOutline) {
          const eo = parsed.essayOutline;
          if (eo.themeType) parts.push(`主题类型：${eo.themeType}`);
          if (eo.title) parts.push(`拟定标题：${eo.title}`);
          if (eo.thesis) parts.push(`总论点：${eo.thesis}`);
          const pts = (eo.points ?? []).filter((p) => p && p.trim().length > 0);
          if (pts.length > 0) parts.push(`分论点：${pts.join(" ｜ ")}`);
          if (eo.materialBasis) parts.push(`材料依据：${eo.materialBasis}`);
        }
        if (parsed.audit) {
          const au = parsed.audit;
          const auditBits = [
            au.scope && `范围=${au.scope}`,
            au.object && `对象=${au.object}`,
            au.questionType && `题型=${au.questionType}`,
            au.form && `格式=${au.form}`,
          ].filter(Boolean);
          if (auditBits.length > 0) {
            parts.push(`审题定位：${auditBits.join(" · ")}`);
          }
        }
        if (parts.length > 0) outlineSummary = parts.join("\n");
      } catch {
        // ignore invalid scaffold json
      }
    }

    const text = buildShenlunAiGradingPrompt({
      question,
      answerText: selectedAttempt.answerText,
      inputMedium: selectedAttempt.inputMedium,
      charCount: selectedAttempt.charCount,
      gridCells: selectedAttempt.gridCells,
      style,
      outlineSummary,
    });
    void navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedStyle(style);
        window.setTimeout(() => setCopiedStyle(null), 2000);
      })
      .catch(() => {
        // 剪贴板权限受限时忽略静默失败
      });
  };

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
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface-2/50 p-3">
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
                  "rounded-control border px-2 py-1 text-2xs font-medium transition-colors",
                  active
                    ? "border-mark/50 bg-mark/15 text-mark"
                    : "border-line bg-surface text-muted hover:text-ink",
                )}
              >
                第 {versionNo} 稿 · {label}
                {a.inputMedium === "paper" ? "（纸笔）" : `（${a.charCount}字）`}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {previousAttempt && (
            <button
              type="button"
              data-shenlun-diff-toggle
              onClick={() => setShowDiff((v) => !v)}
              className={cn(
                "inline-flex items-center gap-1 rounded-control border px-2.5 py-1 text-2xs font-medium",
                showDiff
                  ? "border-accent/50 bg-accent/15 text-accent"
                  : "border-line bg-surface text-muted hover:text-ink",
              )}
            >
              <FileDiff className="size-3" />
              {showDiff ? "收起 Diff" : "对比上一稿 Diff"}
            </button>
          )}
          <button
            type="button"
            data-shenlun-start-revision
            onClick={() => onStartRevision("revision")}
            className="inline-flex items-center gap-1 rounded-control border border-mark/50 bg-mark/15 px-2.5 py-1 text-2xs font-medium text-mark hover:bg-mark/20"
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

      {showDiff && previousAttempt && (
        <RevisionDiffPanel
          beforeText={previousAttempt.answerText}
          afterText={selectedAttempt.answerText}
          beforeLabel="上一稿"
          afterLabel="当前稿"
        />
      )}

      <section className="space-y-2 rounded-card border border-line bg-surface p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-ink">
            我的作答{" "}
            <span className="ml-1 font-normal text-subtle num">
              {selectedAttempt.inputMedium === "paper"
                ? `纸笔作答 · 约 ${selectedAttempt.charCount} 字`
                : `${selectedAttempt.charCount} 字 / ${selectedAttempt.gridCells} 格`}
            </span>
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-shenlun-ai-prompt="standard"
              onClick={() => handleCopyPrompt("standard")}
              className="inline-flex items-center gap-1 rounded-control border border-accent/40 bg-accent/10 px-2 py-1 text-2xs font-medium text-accent hover:bg-accent/15"
            >
              {copiedStyle === "standard" ? (
                <Check className="size-3" />
              ) : (
                <Copy className="size-3" />
              )}
              {copiedStyle === "standard" ? "已复制精批 Prompt" : "复制 AI 精批"}
            </button>
            <button
              type="button"
              data-shenlun-ai-prompt="upgrade"
              onClick={() => handleCopyPrompt("upgrade")}
              className="inline-flex items-center gap-1 rounded-control border border-line bg-surface-2 px-2 py-1 text-2xs text-muted hover:text-ink"
            >
              {copiedStyle === "upgrade" ? (
                <Check className="size-3 text-positive" />
              ) : (
                <Sparkles className="size-3" />
              )}
              {copiedStyle === "upgrade" ? "已复制升格 Prompt" : "复制升格改写"}
            </button>
          </div>
        </div>
        {selectedAttempt.answerText.trim().length > 0 ? (
          <p className="whitespace-pre-wrap text-[13.5px] leading-7 text-ink/90">
            {selectedAttempt.answerText}
          </p>
        ) : (
          <p className="text-xs text-subtle">
            （纸笔手写提交，未录入电子稿；可直接对照下方参考答案逐点自评）
          </p>
        )}
      </section>

      <DiagnosisReferenceViewer
        references={question.references}
        refTabLabels={refTabLabels}
      />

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
            <div className="space-y-1.5 rounded-control border border-line bg-surface-2/40 p-2.5 text-xs leading-6">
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
                  <div className="whitespace-pre-wrap rounded-control border border-line bg-surface-2/40 p-2.5 text-xs leading-6 text-muted">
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
                        className="space-y-1.5 rounded-[4px] border border-line bg-surface-2/30 p-2.5 text-2xs leading-5"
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
                  <div className="rounded-[4px] border border-negative/25 bg-negative/5 p-2.5 text-2xs">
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

      <DiagnosisChecklistCard
        question={question}
        attemptId={selectedAttempt.id}
        reviewMap={reviewMap}
        reviewProgress={reviewProgress}
        anchorsByPoint={anchorsByPoint}
        cluesByPointId={cluesByPointId}
        onUpsertReview={onUpsertReview}
        onLocateParagraph={onLocateParagraph}
      />

      {nextQuestions.length > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-surface-2/40 px-3.5 py-2.5 text-2xs">
          <span className="font-medium text-ink">同题型趁热迁移练：</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {nextQuestions.map((nq) => (
              <Link
                key={nq}
                href={`/shenlun/q/${nq}`}
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2 py-1 font-mono text-ink hover:border-accent/50 hover:text-accent"
              >
                {nq}
                <ArrowRight className="size-3" />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
