"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import type {
  RawRichParagraph,
  RawStepDrillBlock,
  RawStepDrillStep,
} from "@kg/tutorial/interactive-blocks";
import {
  decodeStepDrillAnswers,
  encodeStepDrillAnswers,
  expectedStepAnswers,
  richTextToPlain,
  scoreStepDrill,
} from "@kg/tutorial/interactive-blocks";
import { RichParagraphs, RichText } from "@/components/tutorial/rich-text";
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
  return (
    <span className={className}>
      <RichText tokens={value} />
    </span>
  );
}

interface DrillDraftPayload {
  stepIndex: number;
  answers: Record<string, string>;
  confirmed: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseDraftPayload(payload: string | undefined): DrillDraftPayload | null {
  if (!payload) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  if (
    typeof parsed.stepIndex !== "number" ||
    !Number.isInteger(parsed.stepIndex) ||
    parsed.stepIndex < 0
  ) {
    return null;
  }
  if (!isRecord(parsed.answers)) return null;
  const answers: Record<string, string> = {};
  for (const [stepId, key] of Object.entries(parsed.answers)) {
    if (typeof key === "string") answers[stepId] = key;
  }
  return {
    stepIndex: parsed.stepIndex,
    answers,
    confirmed: parsed.confirmed === true,
  };
}

function optionLabel(
  step: RawStepDrillStep,
  key: string | undefined,
): string {
  if (!key) return "未答";
  const option = step.options.find((candidate) => candidate.key === key);
  if (!option) return key;
  return `${key}. ${richTextToPlain(option.text)}`;
}

/**
 * 分步推演（M41）
 *
 * 每一步一个单选小问；确认后显示对错、选项 note 与解析，再进入下一步。
 * 分步草稿写 drafts[blockId].payload；完成后写 answers[blockId]，
 * 与选择题共用复习排期与「重做本页题目」。
 */
export function StepDrillBlock({ block }: { block: RawStepDrillBlock }) {
  const { ready, progress, setAnswer, setDraft, clearAnswer } =
    useTutorialProgress();
  const saved = progress.answers[block.id];
  const savedSummary = useMemo(
    () =>
      saved
        ? Object.fromEntries(decodeStepDrillAnswers(saved.choice))
        : null,
    [saved],
  );
  const submitted = Boolean(saved);

  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [finished, setFinished] = useState(false);
  const startedAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (saved) {
      setAnswers(
        Object.fromEntries(decodeStepDrillAnswers(saved.choice)),
      );
      setFinished(true);
      setConfirmed(false);
      setSelected(null);
      setStepIndex(0);
      return;
    }
    const payload = parseDraftPayload(progress.drafts[block.id]?.payload);
    if (payload) {
      const nextIndex = Math.min(
        Math.max(payload.stepIndex, 0),
        block.steps.length - 1,
      );
      const nextStep = block.steps[nextIndex];
      setStepIndex(nextIndex);
      setAnswers(payload.answers);
      setSelected(nextStep ? payload.answers[nextStep.id] ?? null : null);
      setConfirmed(payload.confirmed);
      setFinished(false);
      return;
    }
    setStepIndex(0);
    setAnswers({});
    setSelected(null);
    setConfirmed(false);
    setFinished(false);
  }, [
    ready,
    block.id,
    block.steps,
    saved?.choice,
    saved?.at,
    progress.drafts[block.id]?.payload,
  ]);

  const expected = expectedStepAnswers(block);
  const step = block.steps[Math.min(stepIndex, block.steps.length - 1)];
  const showSummary = submitted || finished;
  const summaryAnswers = submitted ? savedSummary ?? {} : answers;
  const correctCount = block.steps.filter(
    (candidate) => summaryAnswers[candidate.id] === candidate.answer,
  ).length;
  const allCorrect =
    showSummary && correctCount === block.steps.length && block.steps.length > 0;

  const persist = (
    nextIndex: number,
    nextAnswers: Record<string, string>,
    nextConfirmed: boolean,
  ) => {
    setDraft(block.id, {
      choice: null,
      excludedKeys: [],
      payload: JSON.stringify({
        stepIndex: nextIndex,
        answers: nextAnswers,
        confirmed: nextConfirmed,
      }),
    });
  };

  const choose = (key: string) => {
    if (!step || showSummary || confirmed) return;
    if (startedAtRef.current === null) startedAtRef.current = Date.now();
    const nextAnswers = { ...answers, [step.id]: key };
    setAnswers(nextAnswers);
    setSelected(key);
    persist(stepIndex, nextAnswers, false);
  };

  const confirm = () => {
    if (!step || showSummary || confirmed || !selected) return;
    setConfirmed(true);
    persist(stepIndex, answers, true);
  };

  const finish = () => {
    const assignments = block.steps.map(
      (candidate) =>
        [candidate.id, answers[candidate.id] ?? ""] as [string, string],
    );
    const durationMs = startedAtRef.current
      ? Date.now() - startedAtRef.current
      : undefined;
    setAnswer(block.id, {
      choice: encodeStepDrillAnswers(assignments),
      correct: scoreStepDrill(expected, assignments),
      at: Date.now(),
      ...(durationMs === undefined ? {} : { durationMs }),
    });
    setFinished(true);
  };

  const next = () => {
    if (!confirmed) return;
    if (stepIndex >= block.steps.length - 1) {
      finish();
      return;
    }
    const nextIndex = stepIndex + 1;
    const nextStep = block.steps[nextIndex];
    setStepIndex(nextIndex);
    setSelected(nextStep ? answers[nextStep.id] ?? null : null);
    setConfirmed(false);
    persist(nextIndex, answers, false);
  };

  const redo = () => {
    clearAnswer(block.id);
    startedAtRef.current = null;
    setAnswers({});
    setSelected(null);
    setConfirmed(false);
    setFinished(false);
    setStepIndex(0);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (showSummary) return;
    if (event.key === "Enter") {
      const target = event.target;
      if (target instanceof HTMLElement && target.tagName === "BUTTON") {
        return;
      }
      event.preventDefault();
      if (confirmed) next();
      else confirm();
      return;
    }
    const key = event.key.toUpperCase();
    if (/^[A-E]$/u.test(key)) {
      event.preventDefault();
      choose(key);
    }
  };

  if (!ready) {
    return (
      <section className="rounded-card border border-line bg-surface p-4">
        <p className="text-xs text-subtle">正在读取本机进度…</p>
      </section>
    );
  }

  if (showSummary) {
    return (
      <section className="rounded-card border border-line bg-surface p-4">
        <header className="space-y-1">
          <p className="text-xs text-subtle">
            分步推演 · {block.steps.length} 步
          </p>
          {block.title ? (
            <h3 className="text-sm font-medium text-ink">{block.title}</h3>
          ) : null}
        </header>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface-2/50 px-3 py-2">
          <p
            className={cn(
              "text-sm font-medium",
              allCorrect ? "text-positive" : "text-ink",
            )}
          >
            {allCorrect
              ? `${block.steps.length} 步全对`
              : `答对 ${correctCount}/${block.steps.length} 步`}
          </p>
          <button
            type="button"
            onClick={redo}
            className="inline-flex items-center gap-1 rounded-control border border-line bg-surface px-2.5 py-1 text-xs text-muted hover:bg-surface-2 hover:text-ink"
          >
            <RotateCcw className="size-3" aria-hidden />
            重做
          </button>
        </div>

        <ol className="mt-3 space-y-2">
          {block.steps.map((candidate, index) => {
            const picked = summaryAnswers[candidate.id];
            const correct = picked === candidate.answer;
            return (
              <li
                key={candidate.id}
                className="rounded-lg border border-line px-3 py-2.5"
              >
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-2xs num text-subtle">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] leading-[1.8] text-ink">
                      <BlockText value={candidate.prompt} />
                    </p>
                    <p className="mt-1 text-2xs leading-5 text-subtle">
                      你的答案：{optionLabel(candidate, picked)}
                      {" · "}正确答案：{optionLabel(candidate, candidate.answer)}
                    </p>
                    <details className="mt-1.5">
                      <summary className="cursor-pointer text-2xs text-accent">
                        看解析
                      </summary>
                      <div className="mt-1.5">
                        <RichParagraphs
                          paragraphs={candidate.explanation}
                          compact
                        />
                      </div>
                    </details>
                  </div>
                  {correct ? (
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-positive"
                      aria-hidden
                    />
                  ) : (
                    <X
                      className="mt-0.5 size-4 shrink-0 text-negative"
                      aria-hidden
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        {block.summary && block.summary.length > 0 ? (
          <div className="mt-3 border-t border-line pt-3">
            <RichParagraphs paragraphs={block.summary} compact />
          </div>
        ) : null}
      </section>
    );
  }

  if (!step) return null;

  const picked = answers[step.id];
  const isCorrect = picked === step.answer;
  const pickedOption = step.options.find(
    (candidate) => candidate.key === picked,
  );
  const correctOption = step.options.find(
    (candidate) => candidate.key === step.answer,
  );

  return (
    <section
      className="rounded-card border border-line bg-surface p-4"
      onKeyDown={onKeyDown}
      aria-label={block.title ?? "分步推演"}
    >
      <header className="space-y-1">
        <p className="text-xs text-subtle">
          分步推演 · 第 {stepIndex + 1}/{block.steps.length} 步
        </p>
        {block.title ? (
          <h3 className="text-sm font-medium text-ink">{block.title}</h3>
        ) : null}
        {block.intro && block.intro.length > 0 ? (
          <RichParagraphs paragraphs={block.intro} compact />
        ) : null}
      </header>

      <div className="mt-3 flex items-center gap-2">
        <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-3">
          <div
            className="h-full rounded-full bg-mark transition-[width] duration-300 motion-reduce:transition-none"
            style={{
              width: `${((stepIndex + 1) / block.steps.length) * 100}%`,
            }}
          />
        </div>
        <span className="catalog-no text-2xs text-subtle">
          {stepIndex + 1}/{block.steps.length}
        </span>
      </div>

      <p className="mt-3 text-[13.5px] leading-[1.8] text-ink">
        <BlockText value={step.prompt} />
      </p>

      <div
        role="group"
        aria-label={`第 ${stepIndex + 1} 步选项`}
        className="mt-3 space-y-2"
      >
        {step.options.map((option) => {
          const isPicked = picked === option.key;
          const isAnswer = option.key === step.answer;
          const optionClass = confirmed
            ? isAnswer
              ? "border-positive/50 bg-positive/10"
              : isPicked
                ? "border-negative/50 bg-negative/10"
                : "border-line bg-surface opacity-60"
            : isPicked
              ? "border-accent/60 bg-accent/10"
              : "border-line bg-surface hover:border-accent/40 hover:bg-surface-2";
          return (
            <button
              key={option.key}
              type="button"
              onClick={() => choose(option.key)}
              disabled={confirmed}
              aria-pressed={isPicked}
              data-step-option={option.key}
              className={cn(
                "flex w-full items-start gap-2 rounded-lg border px-3 py-2.5 text-left text-[13.5px] leading-[1.8] transition-colors disabled:cursor-default",
                optionClass,
              )}
            >
              <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-2xs num text-subtle">
                {option.key}
              </span>
              <span className="min-w-0 flex-1 text-ink">
                <BlockText value={option.text} />
              </span>
              {confirmed && isAnswer ? (
                <Check
                  className="mt-0.5 size-4 shrink-0 text-positive"
                  aria-hidden
                />
              ) : confirmed && isPicked ? (
                <X
                  className="mt-0.5 size-4 shrink-0 text-negative"
                  aria-hidden
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {confirmed ? (
        <div
          aria-live="polite"
          className="mt-3 rounded-lg border border-line bg-surface-2/50 px-3 py-2.5"
        >
          <p
            className={cn(
              "text-xs font-medium",
              isCorrect ? "text-positive" : "text-negative",
            )}
          >
            {isCorrect ? "回答正确" : `回答错误 · 正确答案 ${step.answer}`}
          </p>
          {!isCorrect && pickedOption?.note ? (
            <p className="mt-1 text-2xs leading-5 text-muted">
              你选的 {pickedOption.key}：
              <BlockText value={pickedOption.note} />
            </p>
          ) : null}
          {correctOption?.note ? (
            <p className="mt-1 text-2xs leading-5 text-muted">
              正确答案 {correctOption.key}：
              <BlockText value={correctOption.note} />
            </p>
          ) : null}
          <div className="mt-2">
            <RichParagraphs paragraphs={step.explanation} compact />
          </div>
        </div>
      ) : null}

      <div className="mt-3 flex items-center justify-end gap-2">
        {confirmed ? (
          <button
            type="button"
            onClick={next}
            data-step-next
            className="inline-flex items-center justify-center rounded-control border border-accent/40 bg-accent-soft px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent/15"
          >
            {stepIndex >= block.steps.length - 1 ? "完成" : "下一步"}
          </button>
        ) : (
          <button
            type="button"
            onClick={confirm}
            disabled={!picked}
            data-step-confirm
            className="inline-flex items-center justify-center rounded-control border border-accent/40 bg-accent-soft px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent/15 disabled:cursor-not-allowed disabled:opacity-50"
          >
            确认
          </button>
        )}
      </div>
    </section>
  );
}
