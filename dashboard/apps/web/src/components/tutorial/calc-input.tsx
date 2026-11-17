"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Check, Lightbulb, RotateCcw, X } from "lucide-react";
import type {
  RawCalcInputBlock,
  RawRichParagraph,
} from "@kg/tutorial/interactive-blocks";
import {
  analyzeCalcInput,
  parseCalcInput,
  scoreCalcInput,
} from "@kg/tutorial/interactive-blocks";
import { RichParagraph, RichParagraphs } from "@/components/tutorial/rich-text";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";
import { cn } from "@/lib/cn";

function BlockText({
  value,
  className,
}: {
  value: string | RawRichParagraph;
  className?: string;
}) {
  if (typeof value === "string") {
    return <span className={className}>{value}</span>;
  }
  return <RichParagraph tokens={value} className={className} />;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: 2,
  }).format(value);
}

function formatFactor(factor: number): string {
  if (factor >= 1) return `${formatNumber(factor)} 倍`;
  return `1/${formatNumber(1 / factor)}`;
}

/**
 * 估算填空（M51-ZLX）
 *
 * 资料分析专用：输入一个数值，按绝对容差判分。
 * - 草稿写 drafts[blockId].choice，刷新可恢复；
 * - 提交写 answers[blockId]，与选择题共用复习排期与「重做本页题目」；
 * - 不计入 297 道例题的正确率，只作为互动练习计数。
 */
export function CalcInputBlock({ block }: { block: RawCalcInputBlock }) {
  const { ready, progress, setAnswer, setDraft, clearAnswer } =
    useTutorialProgress();
  const saved = progress.answers[block.id];
  const draft = progress.drafts[block.id]?.choice ?? "";
  const [raw, setRaw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const resetAtRef = useRef(0);
  const inputId = `calc-input-${block.id}`;

  useEffect(() => {
    if (!ready) return;
    setRaw(saved?.choice ?? draft);
    setError(null);
  }, [ready, block.id, saved?.choice, draft]);

  const submitted = Boolean(saved);
  const correct = saved?.correct === true;
  const analysis = analyzeCalcInput(
    block,
    submitted ? (saved?.choice ?? "") : raw,
  );
  const parsed = submitted ? analysis.value : null;
  const unitSuffix = block.unit ? ` ${block.unit}` : "";
  const expectedLabel = `${formatNumber(block.answerValue)}${unitSuffix}`;
  const toleranceLabel = `±${formatNumber(block.tolerance)}${unitSuffix}`;
  const allowedLabel = `${formatNumber(analysis.allowedMin)}–${formatNumber(
    analysis.allowedMax,
  )}${unitSuffix}`;

  const handleChange = (value: string) => {
    if (submitted) return;
    setRaw(value);
    setError(null);
    if (startedAtRef.current === null) startedAtRef.current = Date.now();
    setDraft(block.id, { choice: value, excludedKeys: [] });
  };

  const submit = () => {
    if (submitted) return;
    // 「重做」按钮会在原位置切回「提交答案」；部分浏览器会把同一次点击的
    // 默认动作落到新按钮上，导致空表单被立即提交。这里做一个短保护。
    if (Date.now() - resetAtRef.current < 600) return;
    const value = parseCalcInput(raw);
    if (value === null) {
      setError("请输入数字，例如 1928 或 3.2；单位不用填。");
      return;
    }
    if (startedAtRef.current === null) startedAtRef.current = Date.now();
    const result = scoreCalcInput(block, raw);
    setAnswer(block.id, {
      choice: String(result.value ?? value),
      correct: result.correct,
      at: Date.now(),
      durationMs: Date.now() - startedAtRef.current,
    });
    setError(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      submit();
    }
  };

  const redo = () => {
    resetAtRef.current = Date.now();
    clearAnswer(block.id);
    setRaw("");
    setError(null);
    startedAtRef.current = null;
  };

  return (
    <section
      className="rounded-card border border-line bg-surface p-4"
      aria-label={block.title ?? "估算填空"}
      data-calc-input
    >
      <header className="space-y-1">
        <p className="text-xs text-subtle">
          估算填空
          {block.source ? ` · ${block.source}` : ""}
        </p>
        {block.title ? (
          <h3 className="text-sm font-medium text-ink">{block.title}</h3>
        ) : null}
      </header>

      <div className="mt-2">
        <BlockText
          value={block.prompt}
          className="text-[13.5px] leading-[1.8] text-ink"
        />
      </div>

      {block.hint && !submitted ? (
        <details className="mt-3 rounded-lg border border-line bg-surface-2/40 px-3 py-2">
          <summary className="flex cursor-pointer items-center gap-1.5 text-xs text-accent">
            <Lightbulb className="size-3.5" aria-hidden />
            先看提示（不直接给答案）
          </summary>
          <div className="mt-2 text-2xs leading-5 text-muted">
            <BlockText value={block.hint} />
          </div>
        </details>
      ) : null}

      <form
        className="mt-3"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label htmlFor={inputId} className="text-xs text-muted">
          你的答案
        </label>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-control border border-line bg-surface-2 px-2.5 focus-within:border-accent/60">
            <input
              id={inputId}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={submitted ? (saved?.choice ?? raw) : raw}
              onChange={(event) => handleChange(event.target.value)}
              onKeyDown={onKeyDown}
              disabled={submitted}
              aria-invalid={error !== null}
              aria-describedby={error ? `${inputId}-error` : undefined}
              placeholder="填数值"
              className="min-h-11 min-w-0 flex-1 bg-transparent py-2 text-[15px] leading-6 text-ink placeholder:text-subtle disabled:opacity-70"
            />
            {block.unit ? (
              <span className="shrink-0 text-xs text-subtle">{block.unit}</span>
            ) : null}
          </div>
          {submitted ? (
            <button
              key="redo"
              type="button"
              onClick={redo}
              className="tap-control inline-flex min-h-11 items-center gap-1.5 rounded-control border border-line bg-surface px-3 text-xs text-muted hover:border-accent/40 hover:text-ink"
            >
              <RotateCcw className="size-3.5" aria-hidden />
              重做
            </button>
          ) : (
            <button
              key="submit"
              type="submit"
              className="tap-control inline-flex min-h-11 items-center justify-center rounded-control border border-accent/40 bg-accent-soft px-4 text-xs font-medium text-accent hover:bg-accent/15"
            >
              提交答案
            </button>
          )}
        </div>
        {!submitted ? (
          <p className="mt-1.5 text-2xs text-subtle">
            允许误差 {toleranceLabel}；只填数值，单位不用填。
          </p>
        ) : null}
        {error ? (
          <p
            id={`${inputId}-error`}
            role="alert"
            className="mt-2 text-2xs text-negative"
          >
            {error}
          </p>
        ) : null}
      </form>

      {submitted ? (
        <div
          aria-live="polite"
          className={cn(
            "mt-3 rounded-lg border px-3 py-2.5",
            correct
              ? "border-positive/40 bg-positive/10"
              : "border-negative/40 bg-negative/10",
          )}
        >
          <p
            className={cn(
              "flex items-center gap-1.5 text-xs font-medium",
              correct ? "text-positive" : "text-negative",
            )}
          >
            {correct ? (
              <Check className="size-4" aria-hidden />
            ) : (
              <X className="size-4" aria-hidden />
            )}
            {correct
              ? `正确 · ${formatNumber(parsed ?? 0)}${unitSuffix}（允许 ${toleranceLabel}）`
              : `再算一次 · 正确答案 ${expectedLabel}`}
          </p>
          {!correct && parsed !== null ? (
            <>
              <p className="mt-1 text-2xs leading-5 text-muted">
                你的答案 {formatNumber(parsed)}
                {unitSuffix}，
                {analysis.magnitudeFactor !== null
                  ? "量级不对"
                  : analysis.direction === "over"
                    ? "估大了"
                    : analysis.direction === "under"
                      ? "估小了"
                      : "与正确答案相差"}
                {analysis.magnitudeFactor === null &&
                analysis.relativeError !== null
                  ? ` ${(analysis.relativeError * 100).toFixed(1)}%`
                  : ""}
                ；允许区间 {allowedLabel}。
              </p>
              {analysis.magnitudeFactor !== null ? (
                <p className="mt-1 text-2xs leading-5 text-warning">
                  你的答案约为正确答案的{" "}
                  {formatFactor(analysis.magnitudeFactor)}
                  ，检查是否漏乘/多乘 10、100、1000。
                </p>
              ) : null}
              {analysis.percentLooksDecimal ? (
                <p className="mt-1 text-2xs leading-5 text-warning">
                  百分数请填 12，不要填 0.12。
                </p>
              ) : null}
            </>
          ) : null}
          <details className="mt-2">
            <summary className="cursor-pointer text-2xs text-accent">
              看解析
            </summary>
            <div className="mt-1.5">
              <RichParagraphs paragraphs={block.explanation} compact />
            </div>
          </details>
        </div>
      ) : null}
    </section>
  );
}
