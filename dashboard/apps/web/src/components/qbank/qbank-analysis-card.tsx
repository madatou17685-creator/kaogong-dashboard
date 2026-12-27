"use client";

import { AlertTriangle, Compass, Lightbulb, MapPin } from "lucide-react";
import { QBANK_PITFALL_ACCURACY_THRESHOLD } from "@kg/qbank/client";
import type { QbankRevealedQuestion } from "@kg/qbank/types";
import { Figure } from "@/components/tutorial/figure";
import type { LocatorMatchKind } from "@/components/qbank/qbank-material-panel";
import { toQbankRawMedia } from "@/lib/qbank-adapter";
import { cn } from "@/lib/cn";

/**
 * 提交后专属解析卡（严禁在未提交时渲染）：
 * - 【参考答案及正确率】（低于 60% 高亮标记高频坑题）
 * - 【题型分类】（原文标签 + 归一化分类胶囊）
 * - 【实战解析】
 * - 花生批注（等宽结构化排版块，支持假设分配树 / 415 份数法，深浅主题自适应）
 * - 材料定位提示（支持点击联动左侧材料高亮定位）
 */
export function QbankAnalysisCard({
  bankKey,
  revealed,
  locatorHighlighted = false,
  locatorMatchKind = "text",
  onToggleLocatorHighlight,
}: {
  bankKey: string;
  revealed: QbankRevealedQuestion;
  locatorHighlighted?: boolean;
  locatorMatchKind?: LocatorMatchKind;
  onToggleLocatorHighlight?: () => void;
}) {
  const isPitfall =
    revealed.referenceAccuracy < QBANK_PITFALL_ACCURACY_THRESHOLD;

  return (
    <div
      data-testid="qbank-analysis-card"
      className="space-y-4 rounded-card border border-line-sheet bg-surface-2/60 p-4"
    >
      {/* 1. 【参考答案及正确率】 + 【题型分类】 */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="rounded-control border border-line bg-surface px-3 py-2.5">
          <p className="text-2xs font-medium tracking-wide text-subtle">
            【参考答案及正确率】
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="font-mono text-base font-bold num text-ink">
              {revealed.answer}
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-xs font-medium num",
                isPitfall
                  ? "border-negative/40 bg-negative-soft text-negative"
                  : "border-positive/40 bg-positive-soft text-positive",
              )}
            >
              {isPitfall ? (
                <AlertTriangle className="size-3" aria-hidden />
              ) : null}
              {revealed.referenceAccuracy}%
              {isPitfall ? " · 坑题" : ""}
            </span>
          </div>
        </div>

        <div className="rounded-control border border-line bg-surface px-3 py-2.5">
          <p className="text-2xs font-medium tracking-wide text-subtle">
            【题型分类】
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="rounded-full border border-line-strong bg-riso-butter px-2 py-0.5 text-2xs font-bold text-riso-ink">
              {revealed.category}
            </span>
            <span className="text-xs font-medium text-ink">
              {revealed.questionType}
            </span>
          </div>
        </div>
      </div>

      {/* 2. 【实战解析】 */}
      <div className="space-y-2">
        <p className="text-xs font-semibold tracking-wide text-accent">
          【实战解析】
        </p>
        <div className="space-y-2 text-[length:calc(14px*var(--wb-scale,1))] leading-[1.8] text-ink">
          {revealed.analysis.map((para, i) => (
            <p key={i} className="whitespace-pre-wrap">
              {para}
            </p>
          ))}
        </div>
      </div>

      {/* 3. 花生批注（结构化等宽排版，深浅色自适应） */}
      {revealed.peanutNotes.length > 0 ? (
        <div className="space-y-2.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-mark">
            <Lightbulb className="size-3.5" aria-hidden />
            花生批注（{revealed.peanutNotes.length}）
          </p>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {revealed.peanutNotes.map((note, idx) => (
              <div
                key={`${note.ref}-${idx}`}
                className="space-y-2 rounded-control border border-mark/30 bg-surface p-3"
              >
                <p className="text-xs font-semibold text-mark">{note.title}</p>
                {note.body ? (
                  <p className="whitespace-pre-wrap text-xs leading-6 text-ink">
                    {note.body}
                  </p>
                ) : null}
                {note.diagramText ? (
                  <pre className="num overflow-x-auto rounded-control border border-line bg-surface-2 px-3 py-2 font-mono text-xs leading-5 text-ink">
                    {note.diagramText}
                  </pre>
                ) : null}
                {note.diagramMedia ? (
                  <Figure
                    media={toQbankRawMedia(bankKey, note.diagramMedia)}
                    zoomable
                  />
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* 4. 材料定位提示 & 真题出处 */}
      {revealed.materialHints.length > 0 || revealed.sourceExam ? (
        <div className="space-y-2 rounded-control border border-line bg-surface px-3 py-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 font-medium text-muted">
              <MapPin className="size-3.5 text-accent" aria-hidden />
              材料定位提示
            </span>
            {onToggleLocatorHighlight &&
            revealed.materialLocators.length > 0 &&
            locatorMatchKind !== "none" ? (
              <button
                type="button"
                onClick={onToggleLocatorHighlight}
                className={cn(
                  "tap-control inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 py-0.5 text-2xs font-medium transition-colors",
                  locatorHighlighted
                    ? "border-line-strong bg-riso-butter text-riso-ink"
                    : "border-line bg-surface-2 text-ink hover:border-line-strong",
                )}
              >
                <Compass className="size-3" aria-hidden />
                {locatorMatchKind === "block"
                  ? locatorHighlighted
                    ? "已定位到对应图表/表格"
                    : "定位到对应图表/表格"
                  : locatorHighlighted
                    ? "已高亮材料原文"
                    : "在材料中高亮定位"}
              </button>
            ) : null}
          </div>
          {revealed.materialHints.map((hint, idx) => (
            <p key={idx} className="leading-5 text-muted">
              • {hint}
            </p>
          ))}
          {revealed.sourceExam ? (
            <p className="border-t border-line/70 pt-1.5 font-mono text-2xs text-subtle">
              真题出处：{revealed.sourceExam}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
