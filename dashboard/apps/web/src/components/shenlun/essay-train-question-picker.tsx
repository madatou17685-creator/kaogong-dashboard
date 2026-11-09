"use client";

import {
  latestShenlunEssayTrainAttempt,
  latestShenlunEssayTrainStepCorrect,
  readShenlunEssayTrainEntry,
  type ShenlunEssayTrainStoreV1,
} from "@/lib/shenlun-essay-train";
import type { ShenlunEssayDrill } from "@kg/tutorial/shenlun-essay-drills";
import type { ShenlunEssayTrainQuestionView } from "@/lib/shenlun-essay-view";
import { cn } from "@/lib/cn";

export type EssayTrainPickerMode = "drill" | "write";

export interface EssayTrainQuestionState {
  done: boolean;
  wrong: boolean;
  draft: boolean;
  written: boolean;
  redo: boolean;
}

export function readEssayTrainQuestionState(
  store: ShenlunEssayTrainStoreV1,
  questionKey: string,
  drill: ShenlunEssayDrill,
): EssayTrainQuestionState {
  const entry = readShenlunEssayTrainEntry(store, questionKey);
  const done = (["step1", "step2", "step3"] as const).every(
    (step) => entry?.[step]?.passed === true,
  );
  const wrong = (["step1", "step2", "step3"] as const).some(
    (step) => latestShenlunEssayTrainStepCorrect(entry, drill, step) === false,
  );
  const latest = latestShenlunEssayTrainAttempt(entry);
  return {
    done,
    wrong,
    draft: Boolean(entry?.draft.trim()),
    written: entry !== null && entry.attempts.length > 0,
    redo: latest?.evaluation === "wrong",
  };
}

export function EssayTrainQuestionPicker({
  questions,
  drills,
  questionKey,
  store,
  onSelect,
  mode = "drill",
  writeReady,
}: {
  questions: readonly ShenlunEssayTrainQuestionView[];
  drills: readonly ShenlunEssayDrill[];
  questionKey: string;
  store: ShenlunEssayTrainStoreV1;
  onSelect: (questionKey: string) => void;
  mode?: EssayTrainPickerMode;
  /** 仅写作模式使用：本题是否已过门禁 */
  writeReady?: (questionKey: string) => boolean;
}) {
  const drillByKey = new Map(
    drills.map((drill) => [drill.questionKey, drill] as const),
  );
  return (
    <div
      data-shenlun-essay-train-picker
      className="flex flex-wrap items-center gap-1.5"
    >
      <span className="mr-1 text-2xs text-subtle">
        {mode === "write" ? "写作" : "真题"}
      </span>
      {questions.map((question) => {
        const drill = drillByKey.get(question.questionKey);
        if (!drill) return null;
        const state = readEssayTrainQuestionState(
          store,
          question.questionKey,
          drill,
        );
        const active = question.questionKey === questionKey;
        const ready = writeReady?.(question.questionKey) ?? state.done;
        const badge =
          mode === "write"
            ? !ready
              ? "先拆题"
              : state.redo
                ? "需重写"
                : state.written
                  ? "已写 ✓"
                  : state.draft
                    ? "草稿"
                    : ""
            : state.done
              ? "✓"
              : state.wrong
                ? "错"
                : "";
        return (
          <button
            key={question.questionKey}
            type="button"
            onClick={() => onSelect(question.questionKey)}
            data-shenlun-essay-train-question={question.questionKey}
            aria-pressed={active}
            className={cn(
              "inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 text-2xs transition-colors",
              active
                ? "border-accent/50 bg-accent/10 text-accent"
                : "border-line bg-surface text-muted hover:text-ink",
              !active && state.wrong && "border-negative/30",
            )}
          >
            <span className="num">{question.year}</span>
            {badge ? (
              <span
                className={cn(
                  "rounded-[3px] px-1 text-[10px] leading-4",
                  badge === "错" || badge === "需重写"
                    ? "bg-negative/15 text-negative"
                    : badge === "✓" || badge === "已写 ✓"
                      ? "bg-positive/15 text-positive"
                      : "bg-surface-2 text-subtle",
                )}
              >
                {badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
