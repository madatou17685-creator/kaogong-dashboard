"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  FileDiff,
  MapPin,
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
import {
  SHENLUN_ERROR_CAUSE_META,
  SHENLUN_UNIFIED_ERROR_CAUSES,
  type ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import {
  buildShenlunAiGradingPrompt,
  type ShenlunAiPromptStyle,
} from "@/lib/shenlun2-prompt";
import { RevisionDiffPanel } from "@/components/shenlun/workspace/revision-diff-panel";
import { cn } from "@/lib/cn";

const POINT_STATUSES: ReadonlyArray<{
  value: "covered" | "partial" | "missed";
  label: string;
  activeClass: string;
}> = [
  {
    value: "covered",
    label: "已覆盖",
    activeClass: "border-positive/50 bg-positive/15 text-positive",
  },
  {
    value: "partial",
    label: "部分",
    activeClass: "border-warning/50 bg-warning/15 text-warning",
  },
  {
    value: "missed",
    label: "遗漏",
    activeClass: "border-negative/50 bg-negative/15 text-negative",
  },
];

const ESSAY_STATUSES: ReadonlyArray<{
  value: "strong" | "adequate" | "needs-work";
  label: string;
  activeClass: string;
}> = [
  {
    value: "strong",
    label: "表现较好",
    activeClass: "border-positive/50 bg-positive/15 text-positive",
  },
  {
    value: "adequate",
    label: "基本达成",
    activeClass: "border-accent/50 bg-accent/15 text-accent",
  },
  {
    value: "needs-work",
    label: "待改进",
    activeClass: "border-negative/50 bg-negative/15 text-negative",
  },
];

function cleanOrgLabel(org: string, index: number): string {
  if (/小马哥/u.test(org)) return "小马哥版";
  if (/白鹭/u.test(org)) return "白鹭版";
  if (/袁东/u.test(org)) return "袁东范文";
  if (/粉笔/u.test(org)) return index === 0 ? "粉笔参考" : org;
  return org || `参考 ${index + 1}`;
}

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
  const [activeRefIndex, setActiveRefIndex] = useState(0);
  const [compareSideBySide, setCompareSideBySide] = useState(false);
  const [copiedStyle, setCopiedStyle] = useState<ShenlunAiPromptStyle | null>(
    null,
  );
  const [showDiff, setShowDiff] = useState(false);

  const reviewMap = useMemo(() => {
    const map = new Map<string, ShenlunReviewRecord>();
    for (const r of reviews) {
      map.set(`${r.itemKind}:${r.itemId}`, r);
    }
    return map;
  }, [reviews]);

  // 上一稿用于 Diff（按时间找到当前稿的前一稿）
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
      materials: question.paperMaterials,
    });
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedStyle(style);
      window.setTimeout(() => setCopiedStyle(null), 2000);
    });
  };

  const toggleCause = (
    itemKind: ShenlunReviewItemKind,
    itemId: string,
    currentStatus: ShenlunReviewStatus,
    currentCauses: readonly ShenlunUnifiedErrorCause[],
    cause: ShenlunUnifiedErrorCause,
    currentNote: string | null,
  ) => {
    const exists = currentCauses.includes(cause);
    const next = exists
      ? currentCauses.filter((c) => c !== cause)
      : [...currentCauses, cause];
    void onUpsertReview({
      attemptId: selectedAttempt.id,
      itemKind,
      itemId,
      status: currentStatus,
      errorCauses: next,
      note: currentNote,
    });
  };

  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const savePointNote = (
    itemKind: ShenlunReviewItemKind,
    itemId: string,
    currentStatus: ShenlunReviewStatus,
    currentCauses: readonly ShenlunUnifiedErrorCause[],
    noteText: string,
  ) => {
    void onUpsertReview({
      attemptId: selectedAttempt.id,
      itemKind,
      itemId,
      status: currentStatus,
      errorCauses: [...currentCauses],
      note: noteText.trim() || null,
    });
  };

  const primaryRef = question.references[activeRefIndex] ?? question.references[0];

  return (
    <div data-shenlun-diagnosis className="space-y-4 pb-6">
      {/* 顶栏：稿件切换 + 二稿精修 + 外部 AI 精批 */}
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

      {/* 一稿 vs 二稿 Diff 视图 */}
      {showDiff && previousAttempt && (
        <RevisionDiffPanel
          beforeText={previousAttempt.answerText}
          afterText={selectedAttempt.answerText}
          beforeLabel="上一稿"
          afterLabel="当前稿"
        />
      )}

      {/* 我的作答 + 外部 AI 精批一键复制 */}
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

      {/* 多版本名师参考答案对照 */}
      {question.references.length > 0 && (
        <section className="space-y-2.5 rounded-card border border-line bg-surface p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {question.references.map((ref, idx) => (
                <button
                  key={ref.referenceId}
                  type="button"
                  onClick={() => {
                    setCompareSideBySide(false);
                    setActiveRefIndex(idx);
                  }}
                  className={cn(
                    "rounded-control border px-2 py-1 text-2xs font-medium transition-colors",
                    !compareSideBySide && activeRefIndex === idx
                      ? "border-accent/50 bg-accent/10 text-accent"
                      : "border-line text-muted hover:text-ink",
                  )}
                >
                  {cleanOrgLabel(ref.organization, idx)}
                </button>
              ))}
            </div>
            {question.references.length > 1 && (
              <button
                type="button"
                onClick={() => setCompareSideBySide((v) => !v)}
                className="text-2xs text-accent hover:underline"
              >
                {compareSideBySide ? "单版查看" : "多版并排对照"}
              </button>
            )}
          </div>

          {compareSideBySide ? (
            <div className="grid gap-3 md:grid-cols-2">
              {question.references.map((ref, idx) => (
                <div
                  key={ref.referenceId}
                  className="space-y-1 rounded-[2px] border border-line bg-surface-2/40 p-2.5"
                >
                  <p className="text-2xs font-semibold text-ink">
                    {cleanOrgLabel(ref.organization, idx)}
                  </p>
                  <p className="whitespace-pre-wrap text-xs leading-6 text-muted">
                    {ref.answerText}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            primaryRef && (
              <p className="whitespace-pre-wrap text-[13.5px] leading-7 text-ink/90">
                {primaryRef.answerText}
              </p>
            )
          )}
        </section>
      )}

      {/* 大作文范文结构解剖 + 逐段结构点评 */}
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
            <div className="space-y-1.5 rounded-[2px] border border-line bg-surface-2/40 p-2.5 text-xs leading-6">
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
                {question.essayDrill.referencePoints.map((pt) => (
                  <li key={pt.text}>{pt.text}</li>
                ))}
              </ol>
            </div>
          )}
          {question.answerNote && (
            <div className="whitespace-pre-wrap text-xs leading-6 text-muted">
              {question.answerNote}
            </div>
          )}
        </section>
      )}

      {/* 逐点三态自评（小题）或 5 维盲评（大作文）+ 统一 6 类错因 */}
      <section className="space-y-2.5 rounded-card border border-line bg-surface p-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-xs font-semibold text-ink">
            {question.isEssay
              ? "大作文 5 维盲评与错因归档"
              : `逐点自评与错因归档（共 ${question.points.length} 条要点）`}
          </h3>
          <span className="text-2xs text-subtle">
            标为未达标后勾选错因，自动同步全库复盘档案
          </span>
        </div>

        <div className="space-y-2.5">
          {!question.isEssay
            ? question.points.map((point, idx) => {
                const rec = reviewMap.get(`point:${point.pointId}`);
                const status = rec?.status ?? null;
                const causes = rec?.errorCauses ?? [];
                const isWeak = status === "partial" || status === "missed";
                const firstPara = point.materialEvidence[0]?.paragraphId ?? null;
                return (
                  <div
                    key={point.pointId}
                    data-shenlun-point-row={point.pointId}
                    className="space-y-2 rounded-[2px] border border-line bg-surface-2/30 p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-medium text-ink">
                          <span className="mr-1.5 font-mono text-2xs text-subtle">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          {point.label}
                        </p>
                        {point.materialEvidence.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2 text-2xs text-subtle">
                            <span>
                              依据：「{point.materialEvidence[0]!.quote.slice(0, 36)}
                              {point.materialEvidence[0]!.quote.length > 36
                                ? "…"
                                : ""}
                              」
                            </span>
                            {firstPara && (
                              <button
                                type="button"
                                onClick={() => onLocateParagraph(firstPara)}
                                className="inline-flex items-center gap-0.5 text-accent hover:underline"
                              >
                                <MapPin className="size-3" />
                                定位原文
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {POINT_STATUSES.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            data-shenlun-point-status={opt.value}
                            onClick={() =>
                              void onUpsertReview({
                                attemptId: selectedAttempt.id,
                                itemKind: "point",
                                itemId: point.pointId,
                                status: opt.value,
                                errorCauses:
                                  opt.value === "covered" ? [] : causes,
                                note: rec?.note ?? null,
                              })
                            }
                            className={cn(
                              "rounded-control border px-2 py-1 text-2xs font-medium transition-colors",
                              status === opt.value
                                ? opt.activeClass
                                : "border-line bg-surface text-muted hover:text-ink",
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {isWeak && (
                      <div className="space-y-2 border-t border-line/70 pt-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="mr-1 text-2xs text-subtle">错因：</span>
                          {SHENLUN_UNIFIED_ERROR_CAUSES.map((cause) => {
                            const selected = causes.includes(cause);
                            return (
                              <button
                                key={cause}
                                type="button"
                                onClick={() =>
                                  toggleCause(
                                    "point",
                                    point.pointId,
                                    status,
                                    causes,
                                    cause,
                                    rec?.note ?? null,
                                  )
                                }
                                className={cn(
                                  "rounded-control border px-2 py-0.5 text-2xs transition-colors",
                                  selected
                                    ? "border-negative/50 bg-negative/15 text-negative"
                                    : "border-line bg-surface text-subtle hover:text-ink",
                                )}
                              >
                                {SHENLUN_ERROR_CAUSE_META[cause].shortLabel}
                              </button>
                            );
                          })}
                        </div>
                        <input
                          type="text"
                          value={
                            noteDrafts[`${selectedAttempt.id}:point:${point.pointId}`] ??
                            rec?.note ??
                            ""
                          }
                          onChange={(e) => {
                            const key = `${selectedAttempt.id}:point:${point.pointId}`;
                            setNoteDrafts((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }));
                          }}
                          onBlur={(e) =>
                            savePointNote(
                              "point",
                              point.pointId,
                              status,
                              causes,
                              e.target.value,
                            )
                          }
                          placeholder="记录漏点/提炼失误原因（失焦自动保存至复盘档案）…"
                          className="w-full rounded-control border border-line bg-canvas/60 px-2.5 py-1 text-2xs text-ink placeholder:text-subtle focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                        />
                      </div>
                    )}
                  </div>
                );
              })
            : question.essayCriteria.map((criterion, idx) => {
                const rec = reviewMap.get(
                  `essay_criterion:${criterion.criterionId}`,
                );
                const status = rec?.status ?? null;
                const causes = rec?.errorCauses ?? [];
                const isWeak = status === "needs-work";
                return (
                  <div
                    key={criterion.criterionId}
                    className="space-y-2 rounded-[2px] border border-line bg-surface-2/30 p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-medium text-ink">
                          <span className="mr-1.5 font-mono text-2xs text-subtle">
                            0{idx + 1}
                          </span>
                          {criterion.label}
                        </p>
                        <ul className="space-y-0.5 text-2xs text-subtle">
                          {criterion.prompts.map((cp) => (
                            <li key={cp}>· {cp}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {ESSAY_STATUSES.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              void onUpsertReview({
                                attemptId: selectedAttempt.id,
                                itemKind: "essay_criterion",
                                itemId: criterion.criterionId,
                                status: opt.value,
                                errorCauses:
                                  opt.value === "needs-work" ? causes : [],
                                note: rec?.note ?? null,
                              })
                            }
                            className={cn(
                              "rounded-control border px-2 py-1 text-2xs font-medium transition-colors",
                              status === opt.value
                                ? opt.activeClass
                                : "border-line bg-surface text-muted hover:text-ink",
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    {isWeak && (
                      <div className="space-y-2 border-t border-line/70 pt-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="mr-1 text-2xs text-subtle">错因：</span>
                          {SHENLUN_UNIFIED_ERROR_CAUSES.map((cause) => {
                            const selected = causes.includes(cause);
                            return (
                              <button
                                key={cause}
                                type="button"
                                onClick={() =>
                                  toggleCause(
                                    "essay_criterion",
                                    criterion.criterionId,
                                    status,
                                    causes,
                                    cause,
                                    rec?.note ?? null,
                                  )
                                }
                                className={cn(
                                  "rounded-control border px-2 py-0.5 text-2xs transition-colors",
                                  selected
                                    ? "border-negative/50 bg-negative/15 text-negative"
                                    : "border-line bg-surface text-subtle hover:text-ink",
                                )}
                              >
                                {SHENLUN_ERROR_CAUSE_META[cause].shortLabel}
                              </button>
                            );
                          })}
                        </div>
                        <input
                          type="text"
                          value={
                            noteDrafts[
                              `${selectedAttempt.id}:essay:${criterion.criterionId}`
                            ] ??
                            rec?.note ??
                            ""
                          }
                          onChange={(e) => {
                            const key = `${selectedAttempt.id}:essay:${criterion.criterionId}`;
                            setNoteDrafts((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }));
                          }}
                          onBlur={(e) =>
                            savePointNote(
                              "essay_criterion",
                              criterion.criterionId,
                              status,
                              causes,
                              e.target.value,
                            )
                          }
                          placeholder="记录该评分维度失分原因（失焦自动保存）…"
                          className="w-full rounded-control border border-line bg-canvas/60 px-2.5 py-1 text-2xs text-ink placeholder:text-subtle focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
        </div>
      </section>
    </div>
  );
}
