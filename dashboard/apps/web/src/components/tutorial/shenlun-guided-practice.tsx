"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type {
  ShenlunGuidedProjection,
  ShenlunGuidedStepProjection,
  ShenlunGuideSortStep,
  ShenlunGuideStep,
} from "@kg/tutorial/shenlun-fangfa/guided-practice";
import {
  emptyStepState,
  isShenlunGuidedStepAttempted,
  type ShenlunGuidedGuideState,
  type ShenlunGuidedStepState,
} from "@/lib/shenlun-guided-learning";
import {
  useShenlunGuidedProgress,
  type ShenlunGuidedProgress,
  type ShenlunGuidedSaveState,
} from "@/components/tutorial/use-shenlun-guided-progress";
import { buildShenlunAnnotationParagraphMeta } from "@/lib/shenlun-annotation";
import { ShenlunAnnotatedText } from "@/components/shenlun/shenlun-annotation-context";
import { ShenlunAnnotationHeader } from "@/components/shenlun/shenlun-annotation-header";
import { ShenlunAnnotationSurface } from "@/components/shenlun/shenlun-annotation-surface";
import {
  useShenlunAnnotations,
  type ShenlunAnnotationController,
} from "@/components/shenlun/use-shenlun-annotations";

/**
 * 真题分步带做（M23.1 / M23.2）
 *
 * - 题干/材料/参考答案/证据全部来自服务端题库投影，组件不复制内容；
 * - 客观步骤先选择再提交，提交后逐项解析，可修改重做；
 * - 开放步骤只存局部草稿，学习者主动点「对照参考思路」才揭示，不做自动判分；
 * - 两级提示、证据、参考中间产物都按需揭示；
 * - 带做状态写 `kg:shenlun-method-guide:v1`，不写正式作答、自测或已读。
 */

const SAVE_LABELS: Record<ShenlunGuidedSaveState, string> = {
  idle: "本机进度",
  saving: "保存中…",
  saved: "已保存到本机",
  error: "保存失败：进度保留在当前页面",
};

function selectionForStep(
  step: ShenlunGuideStep,
  runtime: ShenlunGuidedStepState,
): string[] {
  if (step.kind === "sort") {
    const known = runtime.selection.filter((id) =>
      step.items.some((item) => item.id === id),
    );
    const rest = step.items
      .map((item) => item.id)
      .filter((id) => !known.includes(id));
    return [...known, ...rest];
  }
  return runtime.selection;
}

function SaveBadge({ progress }: { progress: ShenlunGuidedProgress }) {
  if (!progress.ready) {
    return <span className="text-2xs text-subtle">读取本机进度…</span>;
  }
  const label = progress.storageAvailable
    ? progress.saveState === "idle" && progress.hasStoredState
      ? "已恢复本机进度"
      : SAVE_LABELS[progress.saveState]
    : "本机存储不可用：进度只保留在当前页面";
  return (
    <span
      data-guided-save={progress.saveState}
      aria-live="polite"
      className={`text-2xs ${
        progress.saveState === "error" || !progress.storageAvailable
          ? "text-warning"
          : "text-subtle"
      }`}
    >
      {label}
    </span>
  );
}

function QuestionPanel({
  projection,
  step,
  annotationController,
}: {
  projection: ShenlunGuidedProjection;
  step: ShenlunGuidedStepProjection;
  annotationController: ShenlunAnnotationController;
}) {
  const focus = new Set(step.focusParagraphIds);
  const paragraphMeta = useMemo(
    () => buildShenlunAnnotationParagraphMeta(projection.materials),
    [projection.materials],
  );
  const focusedMaterials = projection.materials
    .map((material) => ({
      material,
      focusParagraphs: material.paragraphs.filter((paragraph) =>
        focus.has(paragraph.paragraphId),
      ),
    }))
    .filter((entry) => entry.focusParagraphs.length > 0);
  const firstMaterialLabel = projection.materials.at(0)?.label ?? "";
  const lastMaterialLabel = projection.materials.at(-1)?.label ?? "";

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-line bg-surface-2 px-3 py-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-xs font-medium text-muted">
            题干 · 第 {projection.question.ordinal} 题 ·{" "}
            {projection.question.questionType}
          </p>
          <p className="text-2xs num text-subtle">
            {projection.question.maxScore !== null
              ? `${projection.question.maxScore} 分`
              : "分值未标注"}
            {projection.question.wordLimit
              ? ` · ${projection.question.wordLimit.label}`
              : ""}
          </p>
        </div>
        <p className="mt-1.5 text-[13px] leading-6 text-ink">
          {projection.question.prompt}
        </p>
        {projection.question.requirements.length > 0 ? (
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs leading-5 text-muted">
            {projection.question.requirements.map((requirement) => (
              <li key={requirement}>{requirement}</li>
            ))}
          </ul>
        ) : null}
        <p className="mt-1.5 text-2xs text-subtle">
          题干与要求由题库投影 · {projection.questionKey}
        </p>
      </div>

      {projection.materials.length > 0 ? (
        <ShenlunAnnotationSurface
          controller={annotationController}
          paragraphMeta={paragraphMeta}
          presentation="auto"
          className="space-y-3"
        >
          <ShenlunAnnotationHeader paragraphMeta={paragraphMeta} />
          {focusedMaterials.length === 0 ? (
            <p
              data-guided-material-note
              className="rounded-lg border border-dashed border-line px-3 py-2 text-xs leading-5 text-subtle"
            >
              {step.materialNote ??
                "本步未指定精读段落；可在下方「本题材料」展开全文。"}
            </p>
          ) : (
            <div className="space-y-2" data-guided-materials>
              {focusedMaterials.map(({ material, focusParagraphs }) => {
                const contextParagraphs = material.paragraphs.filter(
                  (paragraph) => !focus.has(paragraph.paragraphId),
                );
                return (
                  <div
                    key={material.materialId}
                    className="rounded-lg border border-line bg-surface-2 px-3 py-2"
                  >
                    <p className="text-xs font-medium text-muted">
                      {material.label}
                      {material.title ? ` · ${material.title}` : ""}
                    </p>
                    <div className="mt-1 space-y-1.5">
                      {focusParagraphs.map((paragraph) => (
                        <p
                          key={paragraph.paragraphId}
                          data-guided-paragraph={paragraph.paragraphId}
                          data-shenlun-annotation-material={material.materialId}
                          data-shenlun-annotation-paragraph={
                            paragraph.paragraphId
                          }
                          className="border-l border-accent/60 pl-2 text-[12px] leading-6 text-ink"
                        >
                          <ShenlunAnnotatedText
                            paragraphId={paragraph.paragraphId}
                            text={paragraph.text}
                          />
                        </p>
                      ))}
                    </div>
                    {contextParagraphs.length > 0 ? (
                      <details className="mt-2 border-t border-line pt-1.5">
                        <summary className="cursor-pointer select-none text-2xs text-subtle hover:text-ink">
                          展开本步所在完整材料（共 {material.paragraphs.length} 段）
                        </summary>
                        <div className="mt-1.5 space-y-1.5">
                          {contextParagraphs.map((paragraph) => (
                            <p
                              key={paragraph.paragraphId}
                              data-shenlun-annotation-material={
                                material.materialId
                              }
                              data-shenlun-annotation-paragraph={
                                paragraph.paragraphId
                              }
                              className="text-xs leading-5 text-muted"
                            >
                              <ShenlunAnnotatedText
                                paragraphId={paragraph.paragraphId}
                                text={paragraph.text}
                              />
                            </p>
                          ))}
                        </div>
                      </details>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}

          <details
            data-guided-all-materials
            className="rounded-lg border border-line bg-surface-2 px-3 py-2"
          >
            <summary className="cursor-pointer select-none text-xs text-muted hover:text-ink">
              本题材料 · {projection.materials.length} 份（{firstMaterialLabel} 至{" "}
              {lastMaterialLabel}）· 展开全文
            </summary>
            <div className="mt-2 space-y-3">
              {projection.materials.map((material) => (
                <div key={material.materialId}>
                  <p className="text-xs font-medium text-muted">
                    {material.label}
                    {material.title ? ` · ${material.title}` : ""}
                  </p>
                  <div className="mt-1 space-y-1.5">
                    {material.paragraphs.map((paragraph) => (
                      <p
                        key={paragraph.paragraphId}
                        data-guided-all-paragraph={paragraph.paragraphId}
                        data-shenlun-annotation-material={material.materialId}
                        data-shenlun-annotation-paragraph={
                          paragraph.paragraphId
                        }
                        className="text-xs leading-5 text-muted"
                      >
                        <ShenlunAnnotatedText
                          paragraphId={paragraph.paragraphId}
                          text={paragraph.text}
                        />
                      </p>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </details>
        </ShenlunAnnotationSurface>
      ) : (
        <p
          data-guided-material-note
          className="rounded-lg border border-dashed border-line px-3 py-2 text-xs leading-5 text-subtle"
        >
          {step.materialNote ??
            "本步未指定精读段落；可在下方「本题材料」展开全文。"}
        </p>
      )}
    </div>
  );
}

function ObjectiveStep({
  step,
  runtime,
  progress,
  onChange,
  onSubmit,
}: {
  step: Extract<ShenlunGuideStep, { kind: "single" | "multiple" }>;
  runtime: ShenlunGuidedStepState;
  progress: ShenlunGuidedProgress;
  onChange: (selection: string[]) => void;
  onSubmit: () => void;
}) {
  const selection = selectionForStep(step, runtime);
  const submitted = runtime.submitted;
  const correct = runtime.correct === true;
  const isSingle = step.kind === "single";

  const toggle = (key: string) => {
    if (isSingle) {
      onChange([key]);
      return;
    }
    onChange(
      selection.includes(key)
        ? selection.filter((item) => item !== key)
        : [...selection, key],
    );
  };

  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="sr-only">{step.instruction}</legend>
        <div className="space-y-1.5">
          {step.options.map((option) => {
            const selected = selection.includes(option.key);
            const isAnswer =
              step.kind === "single"
                ? option.key === step.answer
                : step.answers.includes(option.key);
            const stateClass = submitted
              ? isAnswer
                ? "border-positive/50 bg-positive/10"
                : selected
                  ? "border-negative/50 bg-negative/10"
                  : "border-line bg-surface-2"
              : selected
                ? "border-accent/60 bg-accent/10"
                : "border-line bg-surface-2 hover:bg-surface";
            return (
              <label
                key={option.key}
                data-guided-option={option.key}
                className={`flex cursor-pointer items-start gap-2 rounded-md border px-2.5 py-2 transition-colors ${stateClass}`}
              >
                <input
                  type={isSingle ? "radio" : "checkbox"}
                  name={`guided-${step.stepId}`}
                  value={option.key}
                  checked={selected}
                  onChange={() => toggle(option.key)}
                  className="mt-0.5 size-3.5 accent-[var(--accent)]"
                />
                <span className="min-w-0 flex-1">
                  <span className="text-[12px] leading-5 text-ink">
                    {option.key}. {option.text}
                  </span>
                  {submitted ? (
                    <span
                      className={`mt-1 block text-2xs leading-4 ${
                        isAnswer ? "text-positive" : "text-muted"
                      }`}
                    >
                      {isAnswer ? "✔ 正确项解析：" : "解析："}
                      {option.note}
                    </span>
                  ) : null}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-guided-submit
          onClick={onSubmit}
          disabled={selection.length === 0 || !progress.ready}
          className="rounded-md border border-accent/50 bg-accent/15 px-3 py-1.5 text-xs text-accent hover:bg-accent/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitted ? "重新提交本步" : "提交本步"}
        </button>
        {submitted ? (
          <span
            className={`text-xs ${correct ? "text-positive" : "text-negative"}`}
            aria-live="polite"
          >
            {correct
              ? "本题选对了，解析已展开。"
              : isSingle
                ? "选错了，看下面的选项解析再改。"
                : "还没选全，看下面的选项解析再改。"}
          </span>
        ) : (
          <span className="text-2xs text-subtle">
            {isSingle ? "单选；提交后才显示选项解析。" : "多选；选全再提交，可修改重做。"}
          </span>
        )}
      </div>
    </div>
  );
}

function SortStep({
  step,
  runtime,
  progress,
  onReorder,
  onSubmit,
}: {
  step: ShenlunGuideSortStep;
  runtime: ShenlunGuidedStepState;
  progress: ShenlunGuidedProgress;
  onReorder: (selection: string[]) => void;
  onSubmit: () => void;
}) {
  const order = selectionForStep(step, runtime);
  const itemById = new Map(step.items.map((item) => [item.id, item]));
  const submitted = runtime.submitted;

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    const current = next[index];
    const swap = next[target];
    if (current === undefined || swap === undefined) return;
    next[index] = swap;
    next[target] = current;
    onReorder(next);
  };

  return (
    <div className="space-y-3">
      <ol className="space-y-1.5">
        {order.map((id, index) => {
          const item = itemById.get(id);
          if (!item) return null;
          return (
            <li
              key={id}
              className="flex items-center gap-2 rounded-md border border-line bg-surface-2 px-2 py-1.5"
            >
              <span className="w-5 shrink-0 text-right text-2xs num text-subtle">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1 text-[12px] leading-5 text-ink">
                {item.text}
              </span>
              <span className="flex shrink-0 gap-1">
                <button
                  type="button"
                  aria-label={`上移「${item.text}」`}
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  className="rounded-[3px] border border-line px-1.5 py-0.5 text-2xs text-muted hover:text-ink disabled:opacity-30"
                >
                  上移
                </button>
                <button
                  type="button"
                  aria-label={`下移「${item.text}」`}
                  onClick={() => move(index, 1)}
                  disabled={index === order.length - 1}
                  className="rounded-[3px] border border-line px-1.5 py-0.5 text-2xs text-muted hover:text-ink disabled:opacity-30"
                >
                  下移
                </button>
              </span>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-guided-submit
          onClick={onSubmit}
          disabled={!progress.ready}
          className="rounded-md border border-accent/50 bg-accent/15 px-3 py-1.5 text-xs text-accent hover:bg-accent/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitted ? "重新提交顺序" : "提交顺序"}
        </button>
        {submitted ? (
          <span
            className={`text-xs ${runtime.correct ? "text-positive" : "text-negative"}`}
            aria-live="polite"
          >
            {runtime.correct
              ? "顺序正确。"
              : "顺序还不对，按材料出现顺序再调一次。"}
          </span>
        ) : (
          <span className="text-2xs text-subtle">
            用「上移 / 下移」调整，提交后判定顺序。
          </span>
        )}
      </div>
    </div>
  );
}

function DraftStep({
  step,
  runtime,
  progress,
  onChange,
}: {
  step: Extract<ShenlunGuideStep, { kind: "draft" }>;
  runtime: ShenlunGuidedStepState;
  progress: ShenlunGuidedProgress;
  onChange: (text: string) => void;
}) {
  return (
    <div className="space-y-2">
      <label
        htmlFor={`guided-draft-${step.stepId}`}
        className="block text-xs text-muted"
      >
        本步草稿（只存在本机，不判分）
      </label>
      <textarea
        id={`guided-draft-${step.stepId}`}
        data-guided-draft
        value={runtime.draft}
        onChange={(event) => onChange(event.target.value)}
        rows={4}
        placeholder="先自己写，再点下面的「对照参考思路」。"
        className="w-full resize-y rounded-lg border border-line bg-surface px-2.5 py-2 text-[12px] leading-6 text-ink placeholder:text-subtle"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SaveBadge progress={progress} />
        <span className="text-2xs num text-subtle">
          {runtime.draft.length} / 2000 字
        </span>
      </div>
    </div>
  );
}

function FeedbackPanels({
  step,
  runtime,
  attempted,
  isLastStep,
  projection,
  progress,
}: {
  step: ShenlunGuidedStepProjection;
  runtime: ShenlunGuidedStepState;
  attempted: boolean;
  isLastStep: boolean;
  projection: ShenlunGuidedProjection;
  progress: ShenlunGuidedProgress;
}) {
  const [referencesOpen, setReferencesOpen] = useState(false);
  const hasEvidence = step.evidence.length > 0;
  const isObjective = step.kind !== "draft";
  const sampleVisible = isObjective ? runtime.submitted : runtime.sampleRevealed;

  return (
    <div className="space-y-2">
      <div className="rounded-lg border border-line bg-surface-2 px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted">
            两级提示
            <span className="ml-1 text-2xs num text-subtle">
              已看 {runtime.hintLevel}/2
            </span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              data-guided-hint="1"
              onClick={() => progress.revealHint(step.stepId, 1)}
              disabled={runtime.hintLevel >= 1 || !progress.ready}
              className="rounded-md border border-line px-2 py-1 text-2xs text-muted hover:text-ink disabled:opacity-40"
            >
              给我方法提示
            </button>
            <button
              type="button"
              data-guided-hint="2"
              onClick={() => progress.revealHint(step.stepId, 2)}
              disabled={runtime.hintLevel < 1 || runtime.hintLevel >= 2 || !progress.ready}
              className="rounded-md border border-line px-2 py-1 text-2xs text-muted hover:text-ink disabled:opacity-40"
            >
              再给一步提示
            </button>
          </div>
        </div>
        {runtime.hintLevel >= 1 ? (
          <p className="mt-1.5 text-xs leading-5 text-ink" data-guided-hint-text="1">
            ① {step.hints[0]}
          </p>
        ) : null}
        {runtime.hintLevel >= 2 ? (
          <p className="mt-1 text-xs leading-5 text-ink" data-guided-hint-text="2">
            ② {step.hints[1]}
          </p>
        ) : null}
      </div>

      {hasEvidence ? (
        <div className="rounded-lg border border-line bg-surface-2 px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted">
              本步证据 · {step.evidence.length} 个要点
            </p>
            {runtime.evidenceRevealed ? (
              <span className="text-2xs text-subtle">已揭示</span>
            ) : (
              <button
                type="button"
                data-guided-evidence
                onClick={() => progress.revealEvidence(step.stepId)}
                disabled={!attempted || !progress.ready}
                className="rounded-md border border-line px-2 py-1 text-2xs text-muted hover:text-ink disabled:opacity-40"
              >
                揭示本步证据
              </button>
            )}
          </div>
          {runtime.evidenceRevealed ? (
            <div className="mt-1.5 space-y-2" data-guided-evidence-list>
              {step.evidence.map((entry) => (
                <div key={entry.pointId}>
                  <p className="text-xs font-medium text-ink">
                    {entry.pointLabel}
                  </p>
                  <ul className="mt-0.5 space-y-0.5">
                    {entry.quotes.map((quote) => (
                      <li
                        key={`${entry.pointId}-${quote.paragraphId}-${quote.quote.slice(0, 8)}`}
                        className="border-l border-accent/40 pl-2 text-2xs leading-4 text-muted"
                      >
                        「{quote.quote}」
                        <span className="ml-1 text-subtle">
                          {quote.materialLabel} · {quote.paragraphId}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-2xs text-subtle">
              先完成本步，再按需揭示；不会自动展开。
            </p>
          )}
        </div>
      ) : null}

      {step.kind === "draft" ? (
        <div className="rounded-lg border border-line bg-surface-2 px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-muted">参考中间产物</p>
            {runtime.sampleRevealed ? (
              <span className="text-2xs text-subtle">已对照</span>
            ) : (
              <button
                type="button"
                data-guided-sample
                onClick={() => progress.revealSample(step.stepId)}
                disabled={!attempted || !progress.ready}
                className="rounded-md border border-line px-2 py-1 text-2xs text-muted hover:text-ink disabled:opacity-40"
              >
                对照参考思路
              </button>
            )}
          </div>
          {runtime.sampleRevealed ? (
            <div className="mt-1.5 space-y-2" data-guided-sample-text>
              <p className="text-xs leading-5 text-ink">{step.sample}</p>
              <div>
                <p className="text-2xs font-medium text-muted">自对照清单</p>
                <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-2xs leading-4 text-muted">
                  {step.selfCheck.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <p className="text-2xs text-subtle">
                参考思路不是唯一答案，也不做自动评分；请逐条对照自己的草稿。
              </p>
            </div>
          ) : (
            <p className="mt-1 text-2xs text-subtle">
              先写一句自己的答案，再看参考；未写时按钮不可用。
            </p>
          )}
        </div>
      ) : sampleVisible ? (
        <div
          className="rounded-lg border border-line bg-surface-2 px-3 py-2"
          data-guided-sample-text
        >
          <p className="text-xs font-medium text-muted">参考中间产物</p>
          <p className="mt-1 text-xs leading-5 text-ink">{step.sample}</p>
        </div>
      ) : null}

      {isLastStep && attempted ? (
        <div className="rounded-lg border border-accent/30 bg-accent/5 px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink">
              完整参考答案 · {projection.references.length} 份
            </p>
            {referencesOpen ? (
              <span className="text-2xs text-subtle">
                同源组：组内不构成独立机构共识
              </span>
            ) : (
              <button
                type="button"
                data-guided-reference
                onClick={() => setReferencesOpen(true)}
                className="rounded-md border border-accent/40 px-2 py-1 text-2xs text-accent hover:bg-accent/10"
              >
                查看完整参考答案
              </button>
            )}
          </div>
          {referencesOpen ? (
            <div className="mt-2 space-y-2" data-guided-reference-list>
              {projection.references.map((reference) => (
                <article
                  key={reference.referenceId}
                  className="rounded-md border border-line bg-surface px-2 py-1.5"
                >
                  <p className="text-2xs text-muted">
                    {reference.organization} · {reference.referenceId}
                    {reference.independence === "same-source"
                      ? " · 同源组"
                      : ""}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-ink">
                    {reference.answerText}
                  </p>
                </article>
              ))}
              <p className="text-2xs text-subtle">
                答案由题库投影，不在方法页维护第二份；同源组内不构成独立机构共识。
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {attempted ? (
        <div className="rounded-lg border border-line bg-surface-2 px-3 py-2">
          <p className="text-xs font-medium text-muted">这一步为什么这样做</p>
          <p className="mt-1 text-xs leading-5 text-ink">
            {step.methodExplanation}
          </p>
        </div>
      ) : null}
    </div>
  );
}

function CompletionPanel({
  projection,
  state,
  onResetRequest,
}: {
  projection: ShenlunGuidedProjection;
  state: ShenlunGuidedGuideState;
  onResetRequest: () => void;
}) {
  return (
    <div
      data-guided-complete
      className="rounded-lg border border-positive/40 bg-positive/5 px-3 py-2.5"
    >
      <p className="text-[12px] font-medium text-positive">
        本节带做完成 · {projection.steps.length}/{projection.steps.length} 步
      </p>
      <p className="mt-1 text-xs leading-5 text-muted">
        带做不计入 19 道自测，也不会生成正式作答记录。完成时间{" "}
        {state.completedAt
          ? new Date(state.completedAt).toLocaleString("zh-CN")
          : "—"}
        。
      </p>
      <ol className="mt-2 grid gap-1 sm:grid-cols-2">
        {projection.steps.map((step, index) => (
          <li
            key={step.stepId}
            className="flex gap-1.5 text-2xs leading-4 text-muted"
          >
            <span className="num text-subtle">{index + 1}.</span>
            <span>{step.title}</span>
          </li>
        ))}
      </ol>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <Link
          href={projection.practiceHref}
          prefetch={false}
          data-guided-practice
          className="rounded-md border border-accent/50 bg-accent/15 px-3 py-1.5 text-xs text-accent hover:bg-accent/20"
        >
          去独立实战 · {projection.paper.title} 第 {projection.question.ordinal} 题
        </Link>
        <button
          type="button"
          onClick={onResetRequest}
          className="rounded-md border border-line px-3 py-1.5 text-xs text-muted hover:text-ink"
        >
          重新开始本节带做
        </button>
      </div>
      <p className="mt-1.5 text-2xs text-subtle">
        带做完成不等于掌握；实战提交后才会生成正式作答，再按评分点自评。
      </p>
    </div>
  );
}

export function ShenlunGuidedPractice({
  projection,
}: {
  projection: ShenlunGuidedProjection;
}) {
  const progress = useShenlunGuidedProgress(projection);
  const annotationController = useShenlunAnnotations(projection.questionKey);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const sectionRef = useRef<HTMLElement | null>(null);
  const lastIndexRef = useRef(0);

  const { state } = progress;
  const step = projection.steps[state.stepIndex] ?? projection.steps[0];
  const isLastStep = state.stepIndex === projection.steps.length - 1;

  useEffect(() => {
    if (lastIndexRef.current === state.stepIndex) return;
    lastIndexRef.current = state.stepIndex;
    sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [state.stepIndex]);

  if (!step) {
    return (
      <section className="rounded-card border border-line bg-surface p-4">
        <p className="text-sm text-muted">本节带做还没有步骤。</p>
      </section>
    );
  }

  const runtime = state.steps[step.stepId] ?? emptyStepState();
  const attempted = isShenlunGuidedStepAttempted(step, runtime);
  const selection = selectionForStep(step, runtime);

  return (
    <section
      ref={sectionRef}
      data-shenlun-guided={projection.guideId}
      data-guided-step={state.stepIndex + 1}
      data-guided-total={projection.steps.length}
      data-guided-ready={progress.ready ? "1" : "0"}
      className="scroll-mt-24 rounded-card border border-line bg-surface p-3 sm:p-4"
    >
      <header className="border-b border-line pb-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-xs tracking-wide text-accent">真题带做</p>
            <h2 className="mt-1 text-base font-semibold tracking-tight text-ink">
              {projection.title}
            </h2>
            <p className="mt-1 text-xs text-muted">
              {projection.paper.title} · 第 {projection.question.ordinal} 题 ·{" "}
              {projection.question.questionType}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs num text-muted">
              第 {state.stepIndex + 1} / {projection.steps.length} 步
            </p>
            <SaveBadge progress={progress} />
          </div>
        </div>
        <div
          role="progressbar"
          aria-label="带做步骤进度"
          aria-valuemin={1}
          aria-valuemax={projection.steps.length}
          aria-valuenow={state.stepIndex + 1}
          className="mt-2 h-1 overflow-hidden rounded-full bg-surface-2"
        >
          <div
            className="h-full bg-accent transition-[width]"
            style={{
              width: `${((state.stepIndex + 1) / projection.steps.length) * 100}%`,
            }}
          />
        </div>
        <p className="mt-1.5 text-2xs leading-4 text-subtle">
          {projection.intro}
        </p>
        {progress.staleVersion ? (
          <p
            className="mt-1.5 rounded-md border border-warning/40 bg-warning/10 px-2 py-1 text-2xs leading-4 text-warning"
            data-guided-stale-version
          >
            本机存有旧版本的带做进度：版本已更新，旧进度不混入本次；首次操作会覆盖旧记录。
          </p>
        ) : null}
      </header>

      <div className="mt-3 space-y-3">
        <QuestionPanel
          projection={projection}
          step={step}
          annotationController={annotationController}
        />

        <div className="rounded-lg border border-line bg-surface px-3 py-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[12px] font-medium text-ink">
              {state.stepIndex + 1}. {step.title}
            </h3>
            <span className="rounded-[3px] border border-line px-1.5 py-0.5 text-2xs text-subtle">
              {step.kind === "draft"
                ? "开放步骤"
                : step.kind === "sort"
                  ? "排序"
                  : step.kind === "multiple"
                    ? "多选"
                    : "单选"}
            </span>
          </div>
          <p className="mt-1 text-xs leading-5 text-muted">
            {step.instruction}
          </p>

          <div className="mt-2.5">
            {step.kind === "single" || step.kind === "multiple" ? (
              <ObjectiveStep
                step={step}
                runtime={runtime}
                progress={progress}
                onChange={(nextSelection) =>
                  progress.setSelection(step, nextSelection)
                }
                onSubmit={() => progress.submit(step, selection)}
              />
            ) : null}
            {step.kind === "sort" ? (
              <SortStep
                step={step}
                runtime={runtime}
                progress={progress}
                onReorder={(nextSelection) =>
                  progress.setSelection(step, nextSelection)
                }
                onSubmit={() => progress.submit(step, selection)}
              />
            ) : null}
            {step.kind === "draft" ? (
              <DraftStep
                step={step}
                runtime={runtime}
                progress={progress}
                onChange={(text) => progress.setDraft(step.stepId, text)}
              />
            ) : null}
          </div>

          <div className="mt-3">
            <FeedbackPanels
              step={step}
              runtime={runtime}
              attempted={attempted}
              isLastStep={isLastStep}
              projection={projection}
              progress={progress}
            />
          </div>
        </div>

        {state.completedAt !== null ? (
          <CompletionPanel
            projection={projection}
            state={state}
            onResetRequest={() => setConfirmingReset(true)}
          />
        ) : null}

        {confirmingReset ? (
          <div
            data-guided-reset-confirm
            className="rounded-lg border border-negative/40 bg-negative/5 px-3 py-2"
          >
            <p className="text-xs leading-5 text-ink">
              重新开始只清空本节的步骤、草稿、提示和揭示记录；阅读进度、自测答案和正式作答都不受影响。
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                data-guided-reset-confirm-button
                onClick={() => {
                  progress.reset();
                  setConfirmingReset(false);
                  lastIndexRef.current = 0;
                  sectionRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "start",
                  });
                }}
                className="rounded-md border border-negative/50 px-3 py-1 text-xs text-negative hover:bg-negative/10"
              >
                确认重新开始
              </button>
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className="rounded-md border border-line px-3 py-1 text-xs text-muted hover:text-ink"
              >
                取消
              </button>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              data-guided-prev
              onClick={progress.previous}
              disabled={state.stepIndex === 0}
              className="rounded-md border border-line px-3 py-1.5 text-xs text-muted hover:text-ink disabled:opacity-40"
            >
              上一步
            </button>
            <button
              type="button"
              data-guided-next
              onClick={progress.next}
              disabled={!attempted || state.stepIndex >= projection.steps.length - 1}
              className="rounded-md border border-line px-3 py-1.5 text-xs text-ink hover:border-accent/50 disabled:opacity-40"
            >
              下一步
            </button>
            {!attempted ? (
              <span className="self-center text-2xs text-subtle">
                先完成本步，才能继续。
              </span>
            ) : null}
          </div>
          <button
            type="button"
            data-guided-reset
            onClick={() => setConfirmingReset(true)}
            className="rounded-md border border-line px-2.5 py-1 text-2xs text-subtle hover:text-ink"
          >
            重新开始
          </button>
        </div>

        {state.completedAt === null ? (
          <p className="text-2xs leading-4 text-subtle">
            带做只看过程，不计分、不计入自测；需要独立作答时，完成本节后从最后一步进入实战。
          </p>
        ) : null}
      </div>
    </section>
  );
}
