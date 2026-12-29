"use client";

import { useMemo, useState } from "react";
import { Check, ClipboardPaste, Copy, Sparkles, X } from "lucide-react";
import type { ShenlunInputMedium } from "@kg/db";
import type { GuidedExampleData } from "@/components/shenlun/learn/shenlun-guided-types";
import { buildUnifiedQuestionFromGuidedData } from "@/lib/shenlun-guided-projection";
import {
  buildShenlunAiGradingPrompt,
  type ShenlunAiPromptStyle,
} from "@/lib/shenlun2-prompt";
import {
  parseShenlunAiFeedback,
  type ParsedShenlunAiFeedback,
} from "@/lib/shenlun2-ai-parser";

export { buildUnifiedQuestionFromGuidedData };

/**
 * Layer 3：外部 AI 零成本闭环精批卡（复用 guidedData，零双份 RSC、零额外网络请求）
 */
export function GuidedExternalAiLoop({
  data,
  answerText,
  inputMedium,
  charCount,
  gridCells,
  outlineSummary,
}: {
  data: GuidedExampleData;
  answerText: string;
  inputMedium: ShenlunInputMedium;
  charCount: number;
  gridCells: number;
  outlineSummary?: string | null;
}) {
  const [copiedStyle, setCopiedStyle] = useState<ShenlunAiPromptStyle | null>(
    null,
  );
  const [fallbackModal, setFallbackModal] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [rawAiText, setRawAiText] = useState("");

  const unifiedQuestion = useMemo(
    () => buildUnifiedQuestionFromGuidedData(data),
    [data],
  );

  const parsed: ParsedShenlunAiFeedback | null = useMemo(() => {
    if (rawAiText.trim().length < 12) return null;
    return parseShenlunAiFeedback({
      rawText: rawAiText.trim(),
      question: unifiedQuestion,
    });
  }, [rawAiText, unifiedQuestion]);

  const handleCopyPrompt = (style: ShenlunAiPromptStyle) => {
    const prompt = buildShenlunAiGradingPrompt({
      question: unifiedQuestion,
      answerText,
      inputMedium,
      charCount,
      gridCells,
      style,
      outlineSummary,
    });
    if (!navigator.clipboard) {
      setFallbackModal(prompt);
      return;
    }
    void navigator.clipboard
      .writeText(prompt)
      .then(() => {
        setCopiedStyle(style);
        window.setTimeout(() => setCopiedStyle(null), 2000);
      })
      .catch(() => setFallbackModal(prompt));
  };

  return (
    <div
      data-guided-ai-loop
      className="space-y-2.5 rounded-control border-2 border-line-strong bg-surface p-3.5 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="font-mono text-[11px] font-bold uppercase tracking-wide text-mark">
            第 3 层反馈 · 外部 AI 零成本精批
          </p>
          <p className="text-2xs text-muted">
            一键打包题干+给定资料+采分表+你的成稿，发给任意外部 AI 精批后粘贴回看解析
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleCopyPrompt("standard")}
            className="riso-pill tap-compact inline-flex items-center gap-1 bg-riso-butter px-2.5 py-1 text-2xs font-bold text-riso-ink hover:bg-riso-coral"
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
            onClick={() => handleCopyPrompt("upgrade")}
            className="riso-pill tap-compact inline-flex items-center gap-1 bg-surface px-2.5 py-1 text-2xs font-semibold text-ink hover:bg-surface-2"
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
            className="riso-tool tap-compact inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-semibold text-ink hover:bg-surface-2"
          >
            <ClipboardPaste className="size-3" />
            {pasteOpen ? "收起粘贴框" : "粘贴 AI 反馈"}
          </button>
        </div>
      </div>

      {pasteOpen ? (
        <div className="space-y-2 rounded-control border border-line bg-surface-2/60 p-3">
          <textarea
            rows={4}
            value={rawAiText}
            onChange={(e) => setRawAiText(e.target.value)}
            placeholder="粘贴外部 AI 给你的全文反馈（包含 shenlun-grading-json 代码块即可自动解析估分、档位与逐条得失）…"
            className="w-full rounded-control border border-line-strong bg-surface p-2 text-xs leading-6 text-ink"
          />
          {parsed ? (
            <div className="space-y-2 rounded-control border border-line bg-surface p-2.5 text-2xs">
              <div className="flex flex-wrap items-center gap-2">
                {parsed.estimatedScore !== null ? (
                  <span className="num rounded bg-riso-butter px-2 py-0.5 font-mono font-bold text-riso-ink">
                    AI 估分 {parsed.estimatedScore}
                    {unifiedQuestion.maxScore
                      ? `/${unifiedQuestion.maxScore}`
                      : ""}
                  </span>
                ) : null}
                {parsed.tier ? (
                  <span className="rounded border border-line bg-surface-2 px-2 py-0.5 font-semibold text-ink">
                    {parsed.tier}
                  </span>
                ) : null}
                {parsed.parseWarning ? (
                  <span className="text-warning">{parsed.parseWarning}</span>
                ) : null}
              </div>
              {parsed.summary ? (
                <p className="font-medium leading-5 text-ink">
                  {parsed.summary}
                </p>
              ) : null}
              {parsed.topActions.length > 0 ? (
                <ul className="list-disc space-y-0.5 pl-4 text-muted">
                  {parsed.topActions.map((act, i) => (
                    <li key={i}>{act}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {fallbackModal !== null ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            aria-hidden
            onClick={() => setFallbackModal(null)}
            className="absolute inset-0 bg-scrim"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="手动复制 AI 精批 Prompt"
            className="riso-card relative z-10 flex max-h-[85dvh] w-full max-w-2xl flex-col gap-3 bg-surface p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display text-sm font-bold text-ink">
                手动复制 AI 精批 Prompt
              </h4>
              <button
                type="button"
                aria-label="关闭弹窗"
                onClick={() => setFallbackModal(null)}
                className="rounded-control p-1 text-subtle hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>
            <textarea
              readOnly
              rows={12}
              value={fallbackModal}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-control border border-line-strong bg-surface-2 p-2.5 text-xs leading-5 text-ink"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
