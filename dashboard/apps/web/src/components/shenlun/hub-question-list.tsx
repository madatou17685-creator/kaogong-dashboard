"use client";

import Link from "next/link";
import type { ShenlunBankManifestQuestion } from "@kg/tutorial";
import type { ShenlunQuestionState } from "@/lib/shenlun-learning";
import { cn } from "@/lib/cn";

const ORDINALS = ["一", "二", "三", "四", "五", "六"];

function ordinalLabel(ordinal: number): string {
  return ORDINALS[ordinal - 1] ?? String(ordinal);
}

function stateLabel(
  state: ShenlunQuestionState | undefined,
): { text: string; className: string } {
  if (!state || state.stage === "not-started") {
    return { text: "未做", className: "text-subtle" };
  }
  if (state.stage === "drafting") {
    return { text: "有草稿", className: "text-muted" };
  }
  if (state.stage === "reviewing") {
    return {
      text: `待自评 ${state.unreviewedPointIds.length} 点`,
      className: "text-muted",
    };
  }
  if (state.stage === "ready-to-revise") {
    return {
      text: `待改进 ${state.weakPointIds.length} 点`,
      className: "text-negative",
    };
  }
  if (state.stage === "reviewed") {
    return { text: "已复盘", className: "text-positive" };
  }
  return { text: "需重做", className: "text-subtle" };
}

export function ShenlunQuestionList({
  questions,
  states,
  emptyText = "没有符合条件的题目。",
}: {
  questions: readonly ShenlunBankManifestQuestion[];
  states: Record<string, ShenlunQuestionState>;
  emptyText?: string;
}) {
  if (questions.length === 0) {
    return <p className="py-6 text-center text-sm text-muted">{emptyText}</p>;
  }

  return (
    <ul className="divide-y divide-line">
      {questions.map((question) => {
        const questionId = question.questionKey.split("/")[1] ?? "";
        const state = states[question.questionKey];
        const badge = stateLabel(state);
        const totalPoints = question.pointIds.length + question.criterionIds.length;
        const reviewed = state?.reviewedPointCount ?? 0;
        return (
          <li key={question.questionKey}>
            <Link
              href={`/shenlun/q/${question.paperId}/${questionId}`}
              prefetch={false}
              className="flex flex-col gap-2 px-1 py-3 transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="text-[11px] text-subtle">
                  {question.year} 江苏 A · 第{ordinalLabel(question.ordinal)}题
                  <span className="mx-1.5 text-subtle">/</span>
                  {question.questionType}
                </p>
                <p className="mt-0.5 truncate text-sm font-medium text-ink">
                  {question.title}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                <span className="tabular-nums">
                  {question.maxScore ?? "—"} 分
                </span>
                <span className="tabular-nums">
                  {question.wordLimitLabel ?? "—"}
                </span>
                <span className="tabular-nums">
                  要点 {reviewed}/{totalPoints}
                </span>
                <span className={cn("tabular-nums", badge.className)}>
                  {badge.text}
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
