"use client";

import type { RefObject } from "react";
import type { SuansuanDraft, SuansuanQuestion } from "@kg/suansuan";
import {
  ScratchPad,
  type QuestionScratchProps,
} from "@/components/suansuan/scratch-pad";

/**
 * 6 种题型的题干渲染与输入（M20 SS3）
 *
 * 只负责渲染与受控输入；判分、计时、键盘提交由 suansuan-drill 统一处理，
 * 保证练习/计时两种模式走同一条判分路径。
 */

export interface QuestionCardProps {
  question: SuansuanQuestion;
  draft: SuansuanDraft;
  onDraftChange: (draft: SuansuanDraft) => void;
  onSubmit: () => void;
  onCompare: (value: "<" | ">") => void;
  disabled: boolean;
  numberRef: RefObject<HTMLInputElement | null>;
  aRef: RefObject<HTMLInputElement | null>;
  xRef: RefObject<HTMLInputElement | null>;
  compareRef: RefObject<HTMLButtonElement | null>;
  /** 题上书写状态；展开时题干框增高并覆盖透明书写层 */
  scratch: QuestionScratchProps;
}

const inputClass =
  "w-full min-h-11 rounded-control border border-line bg-surface px-3 py-2 text-right text-xl num text-ink focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";

function Fraction({
  numerator,
  denominator,
}: {
  numerator: number;
  denominator: number;
}) {
  return (
    <span className="inline-flex flex-col items-center leading-tight">
      <span>{numerator}</span>
      <span className="my-1 block h-px w-20 bg-ink/50" aria-hidden />
      <span>{denominator}</span>
    </span>
  );
}

export function QuestionCard({
  question,
  draft,
  onDraftChange,
  onSubmit,
  onCompare,
  disabled,
  numberRef,
  aRef,
  xRef,
  compareRef,
  scratch,
}: QuestionCardProps) {
  const formId = `suansuan-${question.id}`;

  const numberValue = draft.kind === "number" ? draft.value : "";
  const pairA = draft.kind === "pair" ? draft.a : "";
  const pairX = draft.kind === "pair" ? draft.x : "";
  const compareValue = draft.kind === "compare" ? draft.value : null;

  if (question.type === "sum") {
    return (
      <div className="space-y-4">
        <ScratchPad
          label={`${question.operands.join(" 加 ")} 等于多少`}
          {...scratch}
        >
          <ul className="mx-auto w-32">
            {question.operands.map((operand, index) => (
              <li
                key={`${operand}-${index}`}
                className="flex items-baseline justify-end gap-3 py-0.5"
              >
                <span className="w-3 text-left text-base text-subtle">
                  {index === 0 ? "" : "+"}
                </span>
                <span>{operand}</span>
              </li>
            ))}
            <li className="mt-1 flex justify-end border-t border-ink/50 pt-1">
              <span className="text-subtle">和</span>
            </li>
          </ul>
        </ScratchPad>
        <div>
          <label
            htmlFor={`${formId}-answer`}
            className="text-xs font-medium text-muted"
          >
            和（整数）
          </label>
          <input
            id={`${formId}-answer`}
            ref={numberRef}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            enterKeyHint="done"
            value={numberValue}
            disabled={disabled}
            onChange={(event) =>
              onDraftChange({ kind: "number", value: event.target.value })
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onSubmit();
              }
            }}
            className={`mt-1 ${inputClass}`}
          />
        </div>
      </div>
    );
  }

  if (question.type === "subtract") {
    return (
      <div className="space-y-4">
        <ScratchPad
          label={`${question.left} 减 ${question.right} 等于多少`}
          {...scratch}
        >
          <span>
            {question.left} <span className="text-subtle">−</span>{" "}
            {question.right}
          </span>
        </ScratchPad>
        <div>
          <label
            htmlFor={`${formId}-answer`}
            className="text-xs font-medium text-muted"
          >
            差（整数）
          </label>
          <input
            id={`${formId}-answer`}
            ref={numberRef}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            enterKeyHint="done"
            value={numberValue}
            disabled={disabled}
            onChange={(event) =>
              onDraftChange({ kind: "number", value: event.target.value })
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onSubmit();
              }
            }}
            className={`mt-1 ${inputClass}`}
          />
        </div>
      </div>
    );
  }

  if (question.type === "multiply") {
    return (
      <div className="space-y-4">
        <ScratchPad
          label={`${question.base} 乘以 ${question.ratePct}%，积是多少`}
          {...scratch}
        >
          <span>
            {question.base} <span className="text-subtle">×</span>{" "}
            {question.ratePct}%
          </span>
        </ScratchPad>
        <div>
          <label
            htmlFor={`${formId}-answer`}
            className="text-xs font-medium text-muted"
          >
            积（保留 1 位小数，±1% 内算对）
          </label>
          <input
            id={`${formId}-answer`}
            ref={numberRef}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="done"
            value={numberValue}
            disabled={disabled}
            onChange={(event) =>
              onDraftChange({ kind: "number", value: event.target.value })
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onSubmit();
              }
            }}
            className={`mt-1 ${inputClass}`}
          />
        </div>
      </div>
    );
  }

  if (question.type === "divide") {
    return (
      <div className="space-y-4">
        <ScratchPad
          label={`${question.numerator} 除以 ${question.denominator}，用百分数表示`}
          {...scratch}
        >
          <span className="inline-flex items-center gap-3">
            <Fraction
              numerator={question.numerator}
              denominator={question.denominator}
            />
            <span className="text-subtle">× 100%</span>
          </span>
        </ScratchPad>
        <div>
          <label
            htmlFor={`${formId}-answer`}
            className="text-xs font-medium text-muted"
          >
            百分数（保留 2 位小数，±1% 内算对，不用写 %）
          </label>
          <div className="mt-1 flex items-center gap-2">
            <input
              id={`${formId}-answer`}
              ref={numberRef}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              enterKeyHint="done"
              value={numberValue}
              disabled={disabled}
              onChange={(event) =>
                onDraftChange({ kind: "number", value: event.target.value })
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  onSubmit();
                }
              }}
              className={inputClass}
            />
            <span className="text-lg text-muted" aria-hidden>
              %
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (question.type === "compare") {
    return (
      <div className="space-y-4">
        <ScratchPad
          label={`${question.left.numerator}/${question.left.denominator} 与 ${question.right.numerator}/${question.right.denominator} 比较大小`}
          {...scratch}
        >
          <div className="flex items-center justify-center gap-4">
            <span className="sr-only">左边分数</span>
            <Fraction
              numerator={question.left.numerator}
              denominator={question.left.denominator}
            />
            <span className="text-base text-subtle">
              {compareValue === null ? "?" : compareValue}
            </span>
            <span className="sr-only">右边分数</span>
            <Fraction
              numerator={question.right.numerator}
              denominator={question.right.denominator}
            />
          </div>
        </ScratchPad>
        <fieldset>
          <legend className="text-xs font-medium text-muted">
            左边分数与右边分数相比
          </legend>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <button
              type="button"
              ref={compareRef}
              disabled={disabled}
              onClick={() => onCompare("<")}
              aria-pressed={compareValue === "<"}
              className="min-h-12 rounded-control border border-line bg-surface px-3 py-2 text-base font-medium text-ink hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
            >
              小于 <span aria-hidden>&lt;</span>
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onCompare(">")}
              aria-pressed={compareValue === ">"}
              className="min-h-12 rounded-control border border-line bg-surface px-3 py-2 text-base font-medium text-ink hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
            >
              大于 <span aria-hidden>&gt;</span>
            </button>
          </div>
          <p className="mt-2 text-xs text-subtle">
            键盘：&lt; / &gt; 或左右方向键直接提交
          </p>
        </fieldset>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ScratchPad
        label={`本期量 ${question.current}，增长率 ${question.ratePct}%，求前期 A 与变化量 X`}
        {...scratch}
      >
        <p className="text-xl">
          本期 B = <span className="font-semibold">{question.current}</span>
        </p>
        <p className="mt-1 text-xl">
          增长率 R ={" "}
          <span className="font-semibold">{question.ratePct}%</span>
        </p>
      </ScratchPad>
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
            onChange={(event) =>
              onDraftChange({ kind: "pair", a: event.target.value, x: pairX })
            }
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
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
                const trimmed = pairX.trimStart();
                const toggled = trimmed.startsWith("-")
                  ? trimmed.slice(1)
                  : `-${trimmed}`;
                onDraftChange({ kind: "pair", a: pairA, x: toggled });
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
              onChange={(event) =>
                onDraftChange({ kind: "pair", a: pairA, x: event.target.value })
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  onSubmit();
                }
              }}
              className={inputClass}
            />
          </div>
        </div>
      </div>
      <p className="text-xs text-subtle">
        提示：基期量 A 允许与精确值相差 1% 以内；变化量 X 沿用基期量 A 精确值的 1% 作为容差。
      </p>
    </div>
  );
}
