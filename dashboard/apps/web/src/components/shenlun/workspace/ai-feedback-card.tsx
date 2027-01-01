"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ClipboardPaste,
  Copy,
  Eye,
  ListChecks,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  ShenlunAiFeedbackRecord,
  ShenlunAiFeedbackStyle,
  ShenlunAttemptRecord,
  ShenlunReviewItemKind,
  ShenlunReviewStatus,
  ShenlunUnifiedErrorCause,
} from "@kg/db";
import {
  SHENLUN_ERROR_CAUSE_META,
  type ShenlunUnifiedQuestionProjection,
} from "@/lib/shenlun2-types";
import {
  buildShenlunAiGradingPrompt,
  type ShenlunAiPromptStyle,
} from "@/lib/shenlun2-prompt";
import {
  parseShenlunAiFeedback,
  type ParsedShenlunAiFeedback,
} from "@/lib/shenlun2-ai-parser";
import { cn } from "@/lib/cn";

export function AiFeedbackCard({
  question,
  selectedAttempt,
  previousAttempt = null,
  missedPointTargets = [],
  savedFeedback,
  onSaveAiFeedback,
  onDeleteAiFeedback,
  onBatchBackfillReviews,
}: {
  question: ShenlunUnifiedQuestionProjection;
  selectedAttempt: ShenlunAttemptRecord;
  previousAttempt?: ShenlunAttemptRecord | null;
  missedPointTargets?: readonly string[];
  savedFeedback: ShenlunAiFeedbackRecord | null;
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
  onBatchBackfillReviews: (
    attemptId: string,
    items: ReadonlyArray<{
      itemKind: ShenlunReviewItemKind;
      itemId: string;
      status: ShenlunReviewStatus;
      errorCauses?: readonly ShenlunUnifiedErrorCause[];
      note?: string | null;
    }>,
  ) => Promise<boolean>;
}) {
  const [copiedStyle, setCopiedStyle] = useState<ShenlunAiPromptStyle | null>(
    null,
  );
  const [fallbackPromptModal, setFallbackPromptModal] = useState<string | null>(
    null,
  );
  const [pasteOpen, setPasteOpen] = useState(false);
  const syncKey = `${selectedAttempt.id}:${savedFeedback?.updatedAt ?? 0}`;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
  const [styleChoice, setStyleChoice] = useState<ShenlunAiFeedbackStyle>(
    savedFeedback?.style ?? "standard",
  );
  const [rawDraft, setRawDraft] = useState(savedFeedback?.rawText ?? "");
  const [saving, setSaving] = useState(false);
  const [backfilledTick, setBackfilledTick] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  if (prevSyncKey !== syncKey) {
    setPrevSyncKey(syncKey);
    setStyleChoice(savedFeedback?.style ?? "standard");
    setRawDraft(savedFeedback?.rawText ?? "");
    setPasteOpen(false);
    setLocalError(null);
  }

  const parsedSaved: ParsedShenlunAiFeedback | null = useMemo(
    () =>
      savedFeedback
        ? parseShenlunAiFeedback({
            rawText: savedFeedback.rawText,
            question,
          })
        : null,
    [question, savedFeedback],
  );

  const parsedDraftPreview: ParsedShenlunAiFeedback | null = useMemo(() => {
    const trimmed = rawDraft.trim();
    if (!pasteOpen || trimmed.length < 12) return null;
    return parseShenlunAiFeedback({ rawText: trimmed, question });
  }, [pasteOpen, question, rawDraft]);

  const extractOutlineSummary = (): string | null => {
    if (!selectedAttempt.scaffoldJson) return null;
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
      return parts.length > 0 ? parts.join("\n") : null;
    } catch {
      return null;
    }
  };

  const buildPromptText = (style: ShenlunAiPromptStyle) =>
    buildShenlunAiGradingPrompt({
      question,
      answerText: selectedAttempt.answerText,
      inputMedium: selectedAttempt.inputMedium,
      charCount: selectedAttempt.charCount,
      gridCells: selectedAttempt.gridCells,
      style,
      outlineSummary: extractOutlineSummary(),
      ...(style === "revision-audit" && previousAttempt
        ? {
            previousAnswerText: previousAttempt.answerText,
            previousCharCount: previousAttempt.charCount,
            previousGridCells: previousAttempt.gridCells,
            missedPointTargets,
          }
        : {}),
    });

  const handlePreviewPrompt = (style: ShenlunAiPromptStyle) => {
    setFallbackPromptModal(buildPromptText(style));
  };

  const minimalSchemaExample = useMemo(() => {
    const firstId = question.isEssay
      ? (question.essayCriteria[0]?.criterionId ?? "q3-e1")
      : (question.points[0]?.pointId ?? "q1-p1");
    const sampleStatus = question.isEssay ? "needs-work" : "missed";
    return [
      "```shenlun-grading-json",
      `{ "estimatedScore": ${question.isEssay ? 34 : 15}, "tier": "${question.isEssay ? "二类文" : "二类上"}", "summary": "一句话总评",`,
      `  "items": [{ "itemId": "${firstId}", "status": "${sampleStatus}", "errorCauses": ["material-miss"], "note": "改进建议" }] }`,
      "```",
    ].join("\n");
  }, [question.essayCriteria, question.isEssay, question.points]);

  const handleCopyPrompt = (style: ShenlunAiPromptStyle) => {
    const text = buildPromptText(style);
    if (!navigator.clipboard) {
      setFallbackPromptModal(text);
      return;
    }
    void navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedStyle(style);
        window.setTimeout(() => setCopiedStyle(null), 2000);
      })
      .catch(() => {
        setFallbackPromptModal(text);
      });
  };

  const handleSaveParsed = async (autoBackfill: boolean) => {
    const trimmed = rawDraft.trim();
    if (!trimmed) {
      setLocalError("请先粘贴外部 AI 返回的精批全文");
      return;
    }
    setSaving(true);
    setLocalError(null);
    const parsed = parseShenlunAiFeedback({ rawText: trimmed, question });
    const res = await onSaveAiFeedback({
      attemptId: selectedAttempt.id,
      style: styleChoice,
      rawText: trimmed,
      estimatedScore: parsed.estimatedScore,
      tier: parsed.tier,
      summary: parsed.summary,
      topActions: parsed.topActions,
      parsedJson: parsed.parsedJson,
    });
    if (res && autoBackfill && parsed.items.length > 0) {
      const ok = await onBatchBackfillReviews(
        selectedAttempt.id,
        parsed.items.map((it) => ({
          itemKind: it.itemKind,
          itemId: it.itemId,
          status: it.status,
          errorCauses: it.errorCauses,
          note: it.note,
        })),
      );
      if (ok) {
        setBackfilledTick(true);
        window.setTimeout(() => setBackfilledTick(false), 2500);
      }
    }
    setSaving(false);
    if (res) {
      setPasteOpen(false);
    } else {
      setLocalError("保存失败，请检查网络或重试");
    }
  };

  const handleBackfill = async () => {
    if (!parsedSaved || parsedSaved.items.length === 0) return;
    const ok = await onBatchBackfillReviews(
      selectedAttempt.id,
      parsedSaved.items.map((it) => ({
        itemKind: it.itemKind,
        itemId: it.itemId,
        status: it.status,
        errorCauses: it.errorCauses,
        note: it.note,
      })),
    );
    if (ok) {
      setBackfilledTick(true);
      window.setTimeout(() => setBackfilledTick(false), 2000);
    }
  };

  return (
    <section
      data-shenlun-ai-card
      className="riso-card-sm space-y-3 border-2 border-line-strong bg-surface p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.06em] text-muted">
            外部 AI 零成本闭环精批
          </p>
          <h3 className="text-xs font-bold text-ink">
            1. 复制含题干+材料+采分表 Prompt → 2. 粘贴外部 AI 批改并一键回填自评清单
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-shenlun-ai-prompt="standard"
            onClick={() => handleCopyPrompt("standard")}
            className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-butter px-2.5 py-1 text-2xs font-bold text-riso-ink"
          >
            {copiedStyle === "standard" ? (
              <Check className="size-3" />
            ) : (
              <Copy className="size-3" />
            )}
            {copiedStyle === "standard" ? "已复制精批 Prompt" : "复制 AI 精批"}
          </button>
          {previousAttempt ? (
            <button
              type="button"
              data-shenlun-ai-prompt="revision-audit"
              onClick={() => handleCopyPrompt("revision-audit")}
              className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-mint px-2.5 py-1 text-2xs font-bold text-riso-ink hover:bg-riso-butter"
            >
              {copiedStyle === "revision-audit" ? (
                <Check className="size-3" />
              ) : (
                <Sparkles className="size-3" />
              )}
              {copiedStyle === "revision-audit"
                ? "已复制二稿对比精批"
                : "复制二稿对比精批"}
            </button>
          ) : null}
          <button
            type="button"
            data-shenlun-ai-preview
            onClick={() =>
              handlePreviewPrompt(
                previousAttempt ? "revision-audit" : "standard",
              )
            }
            className="riso-tool tap-control inline-flex items-center gap-1 bg-surface px-2.5 py-1 text-2xs font-medium text-ink hover:bg-surface-2"
          >
            <Eye className="size-3" aria-hidden />
            预览 Prompt
          </button>
          <button
            type="button"
            data-shenlun-ai-prompt="upgrade"
            onClick={() => handleCopyPrompt("upgrade")}
            className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-2.5 py-1 text-2xs font-semibold text-ink hover:bg-surface-2"
          >
            {copiedStyle === "upgrade" ? (
              <Check className="size-3 text-positive" />
            ) : (
              <Sparkles className="size-3" />
            )}
            {copiedStyle === "upgrade" ? "已复制升格 Prompt" : "复制升格改写"}
          </button>
          <button
            type="button"
            onClick={() => setPasteOpen((v) => !v)}
            className="riso-pill tap-control inline-flex items-center gap-1 bg-surface px-2.5 py-1 text-2xs font-semibold text-ink hover:bg-surface-2"
          >
            <ClipboardPaste className="size-3" />
            {savedFeedback
              ? pasteOpen
                ? "收起编辑"
                : "重新粘贴反馈"
              : "粘贴 AI 反馈"}
          </button>
        </div>
      </div>

      {pasteOpen && (
        <div className="space-y-2 rounded-control border border-line bg-surface-2 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-2xs text-muted">
              支持带{" "}
              <code className="rounded-control border border-line bg-surface px-1 text-[11px]">
                ```shenlun-grading-json
              </code>{" "}
              的结构化回复，或任意纯文本批改反馈。
            </span>
            <div className="flex items-center gap-1 text-[11px]">
              {(
                [
                  ["standard", "精准评分"],
                  ["upgrade", "升格改写"],
                ] as const
              ).map(([s, label]) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStyleChoice(s)}
                  className={cn(
                    "rounded-control border px-2 py-0.5",
                    styleChoice === s
                      ? "border-line-strong bg-riso-butter font-bold text-riso-ink"
                      : "border-line bg-surface text-muted",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <textarea
            rows={5}
            value={rawDraft}
            onChange={(e) => setRawDraft(e.target.value)}
            placeholder="在此粘贴外部 AI 给你的全文反馈（含结尾的 shenlun-grading-json 代码块即可自动回填下方自评条目与错因）…"
            aria-label="粘贴 AI 批改反馈内容"
            className="w-full rounded-control border border-line-strong bg-surface p-2 text-xs leading-6 text-ink"
          />
          <details className="rounded-control border border-line bg-surface px-2.5 py-1.5 text-[11px] text-muted">
            <summary className="cursor-pointer select-none font-medium text-ink">
              查看最小 JSON 回填格式示例（兼容 items/points · itemId/pointId/index/title · covered/hit）
            </summary>
            <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap font-mono text-[11px] leading-5 text-ink">
              {minimalSchemaExample}
            </pre>
          </details>
          {parsedDraftPreview && (
            <div
              role="status"
              className={cn(
                "flex items-start gap-1.5 rounded-control border px-2.5 py-1.5 text-[11px]",
                parsedDraftPreview.hasStructured && !parsedDraftPreview.parseWarning
                  ? "border-positive/35 bg-positive/10 text-positive"
                  : "border-warning/40 bg-warning/10 text-warning",
              )}
            >
              {parsedDraftPreview.hasStructured && !parsedDraftPreview.parseWarning ? (
                <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              ) : (
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              )}
              <span>
                {parsedDraftPreview.hasStructured
                  ? `已识别结构化批改：${
                      parsedDraftPreview.estimatedScore !== null
                        ? `估分 ${parsedDraftPreview.estimatedScore}${question.maxScore ? `/${question.maxScore}` : ""} · `
                        : ""
                    }${parsedDraftPreview.tier ? `${parsedDraftPreview.tier} · ` : ""}可回填 ${parsedDraftPreview.items.length} 项自评。${
                      parsedDraftPreview.parseWarning
                        ? ` ${parsedDraftPreview.parseWarning}`
                        : ""
                    }`
                  : parsedDraftPreview.parseWarning}
              </span>
            </div>
          )}
          {localError && (
            <p role="alert" className="text-2xs text-negative">
              {localError}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setPasteOpen(false)}
              className="rounded-control border border-line bg-surface px-3 py-1 text-2xs text-muted hover:text-ink"
            >
              取消
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveParsed(false)}
              className="rounded-control border border-line bg-surface px-3 py-1 text-2xs font-medium text-ink hover:bg-surface-2 disabled:opacity-50"
            >
              仅保存批改原文
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveParsed(true)}
              className="riso-pill tap-control bg-riso-butter px-3.5 py-1 text-2xs font-bold text-riso-ink disabled:opacity-50"
            >
              {saving
                ? "解析保存中…"
                : parsedDraftPreview && parsedDraftPreview.items.length > 0
                  ? `保存并一键回填 ${parsedDraftPreview.items.length} 项自评`
                  : "解析并保存批改档案"}
            </button>
          </div>
        </div>
      )}

      {savedFeedback && !pasteOpen && (
        <div className="space-y-2.5 rounded-control border border-line bg-surface-2 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {savedFeedback.estimatedScore !== null && (
                <span className="rounded-control border border-line-strong bg-riso-butter px-2 py-0.5 font-mono text-xs font-bold text-riso-ink num">
                  AI 估分 {savedFeedback.estimatedScore}
                  {question.maxScore ? `/${question.maxScore}` : ""}
                </span>
              )}
              {savedFeedback.tier && (
                <span className="rounded-control border border-line bg-surface px-2 py-0.5 text-2xs font-semibold text-ink">
                  {savedFeedback.tier}
                </span>
              )}
              <span className="text-[11px] text-subtle">
                {savedFeedback.style === "upgrade" ? "升格改写版" : "精准诊断版"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {parsedSaved && parsedSaved.items.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleBackfill()}
                  className="riso-pill tap-control inline-flex items-center gap-1 bg-riso-mint px-2.5 py-1 text-[11px] font-bold text-riso-ink"
                >
                  {backfilledTick ? (
                    <>
                      <Check className="size-3" />
                      已回填 {parsedSaved.items.length} 项自评
                    </>
                  ) : (
                    <>
                      <ListChecks className="size-3" />
                      一键回填 {parsedSaved.items.length} 项到自评清单
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                aria-label="删除 AI 批改记录"
                onClick={() => void onDeleteAiFeedback(selectedAttempt.id)}
                className="rounded-control p-1 text-subtle hover:text-negative"
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          </div>

          {parsedSaved?.parseWarning && (
            <div
              role="status"
              className="flex items-start gap-1.5 rounded-control border border-warning/40 bg-warning/10 px-2.5 py-1.5 text-[11px] text-warning"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>{parsedSaved.parseWarning}</span>
            </div>
          )}

          {savedFeedback.summary && (
            <p className="text-xs font-medium leading-6 text-ink">
              {savedFeedback.summary}
            </p>
          )}

          {savedFeedback.topActions.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-4 text-2xs text-muted">
              {savedFeedback.topActions.map((act) => (
                <li key={act}>{act}</li>
              ))}
            </ul>
          )}

          {parsedSaved && parsedSaved.items.length > 0 && (
            <div className="space-y-1 border-t border-line pt-2">
              <p className="text-[11px] font-semibold text-subtle">
                逐项识别预览（点击上方「一键回填」即可写入复盘档案）：
              </p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {parsedSaved.items.map((it) => (
                  <div
                    key={`${it.itemKind}:${it.itemId}`}
                    className="rounded-control border border-line bg-surface px-2 py-1.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-1 font-medium text-ink">
                      <span className="truncate">{it.label}</span>
                      <span className="shrink-0 font-mono text-[11px] text-accent">
                        {it.status}
                      </span>
                    </div>
                    {it.errorCauses.length > 0 && (
                      <p className="mt-0.5 text-[11px] text-negative">
                        错因：
                        {it.errorCauses
                          .map((c) => SHENLUN_ERROR_CAUSE_META[c].shortLabel)
                          .join(" · ")}
                      </p>
                    )}
                    {it.note && (
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-muted">
                        {it.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <details className="text-2xs">
            <summary className="cursor-pointer select-none text-subtle hover:text-ink">
              查看粘贴原文 ({savedFeedback.rawText.length} 字)
            </summary>
            <pre className="mt-1.5 max-h-48 overflow-auto whitespace-pre-wrap rounded-control border border-line bg-surface p-2 font-sans text-[11px] leading-5 text-muted">
              {savedFeedback.rawText}
            </pre>
          </details>
        </div>
      )}

      {/* 剪贴板不可用时的手动复制兜底弹窗 */}
      {fallbackPromptModal !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            aria-hidden
            onClick={() => setFallbackPromptModal(null)}
            className="absolute inset-0 bg-scrim"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="查看或复制 AI 精批 Prompt"
            className="riso-card relative z-10 flex max-h-[85vh] w-full max-w-2xl flex-col gap-3 bg-surface p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display text-sm font-bold text-ink">
                查看 / 手动复制 AI 精批 Prompt
              </h4>
              <button
                type="button"
                aria-label="关闭 Prompt 弹窗"
                onClick={() => setFallbackPromptModal(null)}
                className="rounded-control p-1 text-subtle hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="text-2xs text-muted">
              可直接审阅打包给外部 AI 的完整提示词，或点击文本框全选后按 Ctrl/Cmd+C 复制：
            </p>
            <textarea
              readOnly
              rows={12}
              value={fallbackPromptModal}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-control border border-line-strong bg-surface-2 p-2.5 text-xs leading-5 text-ink"
            />
          </div>
        </div>
      )}
    </section>
  );
}
