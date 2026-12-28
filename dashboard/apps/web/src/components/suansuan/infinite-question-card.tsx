"use client";

import type { RefObject } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import {
  DIV_CONVERT_METHODS,
  DIV_CONVERT_METHOD_HINTS,
  DIV_CONVERT_METHOD_LABELS,
  type DivConvertMethod,
  type InfiniteDrillQuestion,
  type InfiniteDrillSubmission,
  type SuansuanPracticeMode,
} from "@kg/suansuan";
import {
  ScratchPad,
  type QuestionScratchProps,
} from "@/components/suansuan/scratch-pad";
import { cn } from "@/lib/cn";

export interface InfiniteQuestionCardProps {
  question: InfiniteDrillQuestion;
  submission: InfiniteDrillSubmission;
  onSubmissionChange: (next: InfiniteDrillSubmission) => void;
  onSubmit: () => void;
  disabled: boolean;
  practiceMode: SuansuanPracticeMode;
  numberRef: RefObject<HTMLInputElement | null>;
  aRef: RefObject<HTMLInputElement | null>;
  xRef: RefObject<HTMLInputElement | null>;
  scratch: QuestionScratchProps;
}

const inputClass =
  "w-full min-h-11 rounded-control border border-line bg-surface px-3 py-2 text-right text-xl num text-ink focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";

export function InfiniteQuestionCard({
  question,
  submission,
  onSubmissionChange,
  onSubmit,
  disabled,
  practiceMode,
  numberRef,
  aRef,
  xRef,
  scratch,
}: InfiniteQuestionCardProps) {
  const formId = `suansuan-inf-${question.id}`;

  const toggleNumberSign = (raw: string): string => {
    const trimmed = raw.trimStart();
    return trimmed.startsWith("-") ? trimmed.slice(1) : `-${trimmed}`;
  };

  if (question.answerMode === "fraction") {
    const value = submission.kind === "fraction" ? submission.value : "";
    const isUnit = (question.expectedFraction?.num ?? 1) === 1;
    return (
      <div className="space-y-4">
        <ScratchPad label={question.prompt} {...scratch}>
          <p className="text-xl font-semibold num text-ink">{question.prompt}</p>
          <p className="mt-1.5 font-sans text-xs font-normal text-muted">
            {question.subHint}
          </p>
        </ScratchPad>
        <div>
          <label
            htmlFor={`${formId}-frac`}
            className="text-xs font-medium text-muted"
          >
            对应分数{isUnit ? "（填 1/n 或直接填分母 n）" : "（填最简分数如 3/8）"}
          </label>
          <input
            id={`${formId}-frac`}
            ref={numberRef}
            type="text"
            inputMode="text"
            autoComplete="off"
            enterKeyHint="done"
            value={value}
            disabled={disabled}
            placeholder={isUnit ? "例如 1/7 或 7" : "例如 3/8"}
            onChange={(e) =>
              onSubmissionChange({ kind: "fraction", value: e.target.value })
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onSubmit();
              }
            }}
            className={`mt-1 ${inputClass}`}
          />
        </div>
      </div>
    );
  }

  if (question.answerMode === "pair" || question.answerMode === "route_pair") {
    const isRoute = question.answerMode === "route_pair";
    const method: DivConvertMethod | null =
      submission.kind === "route_pair" ? submission.method : null;
    const pairA =
      submission.kind === "pair" || submission.kind === "route_pair"
        ? submission.a
        : "";
    const pairX =
      submission.kind === "pair" || submission.kind === "route_pair"
        ? submission.x
        : "";
    const isDivToMulTol =
      question.kind === "div_to_mul" ||
      (question.kind === "div_convert_route" &&
        question.recommendedMethod === "div_to_mul");

    const updatePair = (nextA: string, nextX: string) => {
      if (isRoute) {
        onSubmissionChange({ kind: "route_pair", method, a: nextA, x: nextX });
      } else {
        onSubmissionChange({ kind: "pair", a: nextA, x: nextX });
      }
    };

    const pickMethod = (m: DivConvertMethod) => {
      if (disabled) return;
      onSubmissionChange({ kind: "route_pair", method: m, a: pairA, x: pairX });
      requestAnimationFrame(() => aRef.current?.focus());
    };

    const methodFeedbackVisible =
      isRoute && method !== null && practiceMode === "practice";
    const methodCorrect =
      methodFeedbackVisible && method === question.recommendedMethod;

    return (
      <div className="space-y-4">
        <ScratchPad label={question.prompt} {...scratch}>
          <p className="text-xl font-semibold num text-ink">{question.prompt}</p>
          <p className="mt-1.5 font-sans text-xs font-normal text-muted">
            {question.subHint}
          </p>
        </ScratchPad>

        {isRoute ? (
          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-muted">
              第 1 步 · 先选最优招式（快捷键 1 / 2 / 3）
            </legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {DIV_CONVERT_METHODS.map((m, idx) => {
                const selected = method === m;
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={disabled}
                    aria-pressed={selected}
                    onClick={() => pickMethod(m)}
                    className={cn(
                      "flex min-h-14 flex-col items-start justify-center rounded-control border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60",
                      selected
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-line bg-surface text-ink hover:border-line-strong",
                    )}
                  >
                    <span className="text-xs font-semibold">
                      {idx + 1}. {DIV_CONVERT_METHOD_LABELS[m]}
                    </span>
                    <span className="mt-0.5 text-2xs leading-4 text-muted">
                      {DIV_CONVERT_METHOD_HINTS[m]}
                    </span>
                  </button>
                );
              })}
            </div>
            {methodFeedbackVisible && question.recommendedMethod ? (
              <p
                role="status"
                className={cn(
                  "flex items-center gap-1.5 rounded-control border px-2.5 py-1.5 text-xs",
                  methodCorrect
                    ? "border-positive/40 bg-positive-soft text-positive"
                    : "border-negative/40 bg-negative-soft text-negative",
                )}
              >
                {methodCorrect ? (
                  <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
                ) : (
                  <XCircle className="size-3.5 shrink-0" aria-hidden />
                )}
                <span>
                  {methodCorrect
                    ? `选招正确！${question.methodReason ?? ""}`
                    : `更推荐「${DIV_CONVERT_METHOD_LABELS[question.recommendedMethod]}」：${question.methodReason ?? ""}`}
                </span>
              </p>
            ) : null}
          </fieldset>
        ) : null}

        <div className="space-y-2">
          {isRoute ? (
            <p className="text-xs font-medium text-muted">
              第 2 步 · 填写基期 A 与变化量 X（整数）
            </p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${formId}-a`}
                className="text-xs font-medium text-muted"
              >
                前期 A（整数）
              </label>
              <input
                id={`${formId}-a`}
                ref={aRef}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                enterKeyHint="next"
                value={pairA}
                disabled={disabled}
                onChange={(e) => updatePair(e.target.value, pairX)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (pairX.trim().length === 0) {
                      xRef.current?.focus();
                      return;
                    }
                    onSubmit();
                  }
                }}
                className={`mt-1 ${inputClass}`}
              />
            </div>
            <div>
              <label
                htmlFor={`${formId}-x`}
                className="text-xs font-medium text-muted"
              >
                变化量 X（整数，负增长可为负）
              </label>
              <div className="mt-1 flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={disabled}
                  aria-label="切换变化量 X 正负号"
                  title="切换正负号（负增长点此加减号）"
                  onClick={() => {
                    updatePair(pairA, toggleNumberSign(pairX));
                    xRef.current?.focus();
                  }}
                  className="tap-control inline-flex h-11 min-w-11 shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 px-2.5 font-mono text-sm font-medium text-ink transition-colors hover:border-line-strong disabled:opacity-50"
                >
                  ±
                </button>
                <input
                  id={`${formId}-x`}
                  ref={xRef}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  enterKeyHint="done"
                  value={pairX}
                  disabled={disabled}
                  onChange={(e) => updatePair(pairA, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      onSubmit();
                    }
                  }}
                  className={inputClass}
                />
              </div>
            </div>
          </div>
          <p className="text-xs text-subtle">
            {isDivToMulTol
              ? "精准容差：A 允许 ±1%×|A|；X 收紧至 ±2.5%×|X|（不低于 ±1），漏贴 ±r² 补丁会被拦截提醒。"
              : "容差口径：A 与 X 均允许 ±1%×|A|（不低于 ±1），不要求 A+X=B。"}
          </p>
        </div>
      </div>
    );
  }

  const value = submission.kind === "number" ? submission.value : "";
  return (
    <div className="space-y-4">
      <ScratchPad label={question.prompt} {...scratch}>
        <p className="text-xl font-semibold num text-ink">{question.prompt}</p>
        <p className="mt-1.5 font-sans text-xs font-normal text-muted">
          {question.subHint}
        </p>
      </ScratchPad>
      <div>
        <label
          htmlFor={`${formId}-num`}
          className="text-xs font-medium text-muted"
        >
          估算结果{question.unit ? `（单位 ${question.unit}）` : ""}
        </label>
        <div className="mt-1 flex items-center gap-1.5">
          <button
            type="button"
            disabled={disabled}
            aria-label="切换结果正负号"
            title="切换正负号（±）"
            onClick={() => {
              onSubmissionChange({
                kind: "number",
                value: toggleNumberSign(value),
              });
              numberRef.current?.focus();
            }}
            className="tap-control inline-flex h-11 min-w-11 shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 px-2.5 font-mono text-sm font-medium text-ink transition-colors hover:border-line-strong disabled:opacity-50"
          >
            ±
          </button>
          <input
            id={`${formId}-num`}
            ref={numberRef}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="done"
            value={value}
            disabled={disabled}
            placeholder={
              question.unit ? `输入数值（${question.unit}）` : "输入估算结果"
            }
            onChange={(e) =>
              onSubmissionChange({ kind: "number", value: e.target.value })
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onSubmit();
              }
            }}
            className={inputClass}
          />
          {question.unit ? (
            <span className="shrink-0 text-sm text-muted">{question.unit}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
