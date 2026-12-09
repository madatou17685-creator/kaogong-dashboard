"use client";

import { useState } from "react";
import type {
  ArgumentRole,
  RawArgumentStructureBlock,
  RawRichParagraph,
} from "@kg/tutorial/argument-blocks";
import {
  ARGUMENT_ROLE_LABELS,
  decodeAssignments,
  encodeAssignments,
  rolesForStructure,
  scoreAssignments,
} from "@kg/tutorial/argument-blocks";
import { Check, RotateCcw, X } from "lucide-react";
import {
  RichParagraphs,
  RichText,
} from "@/components/tutorial/rich-text";
import { useTutorialProgress } from "@/components/tutorial/use-tutorial-progress";
import { cn } from "@/lib/cn";

const DIRECTION_LABELS: Record<string, string> = {
  "cause-to-effect": "由因推果",
  "effect-to-cause": "由果推因",
  both: "两种方向",
};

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

/**
 * 论证结构拆解（M12.3）
 *
 * 2–8 段，每段 4 个角色按钮；全部选完才能提交。
 * 提交后逐段显示正确角色与对错；进度写入 localStorage 的 answers。
 */
export function ArgumentStructureBlock({
  block,
}: {
  block: RawArgumentStructureBlock;
}) {
  const { ready, progress, setAnswer, clearAnswer } = useTutorialProgress();
  const saved = progress.answers[block.id];
  const submitted = Boolean(saved);
  const [pending, setPending] = useState<Record<string, string>>({});
  const resetKey = `${block.id}:${submitted ? "1" : "0"}`;
  const [prevResetKey, setPrevResetKey] = useState(resetKey);

  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey);
    if (!submitted) setPending({});
  }

  const decoded = submitted ? decodeAssignments(saved?.choice) : [];
  const chosen = submitted
    ? new Map(decoded)
    : new Map(Object.entries(pending));
  const complete = block.segments.every((segment) => chosen.has(segment.id));
  const correct = saved?.correct ?? false;
  const direction = block.direction
    ? DIRECTION_LABELS[block.direction]
    : null;
  const roles = rolesForStructure(block.roleSet);
  const isPassage = block.roleSet === "passage";

  const choose = (segmentId: string, role: ArgumentRole) => {
    if (submitted) return;
    setPending((current) => ({ ...current, [segmentId]: role }));
  };

  const submit = () => {
    if (submitted || !complete) return;
    const assignments = block.segments.map(
      (segment) => [segment.id, chosen.get(segment.id) ?? ""] as [string, string],
    );
    const expected = Object.fromEntries(
      block.segments.map((segment) => [segment.id, segment.role]),
    );
    setAnswer(block.id, {
      choice: encodeAssignments(assignments),
      correct: scoreAssignments(expected, assignments),
      at: Date.now(),
    });
  };

  const redo = () => {
    clearAnswer(block.id);
    setPending({});
  };

  const segmentClass = (segmentId: string, role: ArgumentRole): string => {
    const picked = chosen.get(segmentId);
    if (submitted) {
      if (role === block.segments.find((item) => item.id === segmentId)?.role) {
        return "border-positive/50 bg-positive/10 text-positive";
      }
      if (role === picked) {
        return "border-negative/50 bg-negative/10 text-negative";
      }
      return "border-line bg-surface opacity-60";
    }
    if (role === picked) {
      return "border-accent/60 bg-accent/10 text-accent";
    }
    return "border-line bg-surface hover:border-accent/40 hover:bg-surface-2";
  };

  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <header className="space-y-1">
        <p className="text-xs text-subtle">
          {isPassage ? "句间结构拆解" : "结构拆解"}
          {direction ? ` · ${direction}` : ""}
        </p>
        {block.title ? (
          <h3 className="text-sm font-medium text-ink">{block.title}</h3>
        ) : null}
        {block.prompt ? (
          <p className="text-[12px] leading-5 text-muted">{block.prompt}</p>
        ) : null}
      </header>

      <div className="mt-3 space-y-3">
        {block.segments.map((segment, index) => {
          const picked = chosen.get(segment.id);
          const segmentCorrect = picked === segment.role;
          return (
            <div
              key={segment.id}
              className={cn(
                "rounded-control border px-3 py-2.5",
                submitted
                  ? segmentCorrect
                    ? "border-positive/40 bg-positive/5"
                    : "border-negative/40 bg-negative/5"
                  : "border-line bg-surface-2/40",
              )}
            >
              <div className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-control border border-line bg-surface text-2xs num text-subtle">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1 text-[13.5px] leading-[1.8] text-ink">
                  <BlockText
                    value={segment.text}
                    className="text-[13.5px] leading-[1.8] text-ink"
                  />
                </div>
                {submitted ? (
                  segmentCorrect ? (
                    <Check className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden />
                  ) : (
                    <X className="mt-0.5 size-4 shrink-0 text-negative" aria-hidden />
                  )
                ) : null}
              </div>

              <div
                role="group"
                aria-label={`第 ${index + 1} 段角色`}
                className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4"
              >
                {roles.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => choose(segment.id, role)}
                    disabled={submitted}
                    aria-pressed={picked === role}
                    className={cn(
                      "rounded-control border px-2 py-1 text-xs transition-colors disabled:cursor-default",
                      segmentClass(segment.id, role),
                    )}
                  >
                    {ARGUMENT_ROLE_LABELS[role]}
                  </button>
                ))}
              </div>

              {submitted ? (
                <p className="mt-1.5 text-xs text-muted">
                  正确角色：{ARGUMENT_ROLE_LABELS[segment.role]}
                  {picked && picked !== segment.role
                    ? ` · 你选的是 ${ARGUMENT_ROLE_LABELS[picked as ArgumentRole] ?? picked}`
                    : ""}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!submitted ? (
          <button
            type="button"
            onClick={submit}
            disabled={!ready || !complete}
            className="inline-flex items-center rounded-control border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs font-medium text-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            提交结构
          </button>
        ) : (
          <p
            className={cn(
              "text-xs font-medium",
              correct ? "text-positive" : "text-negative",
            )}
            aria-live="polite"
          >
            {correct ? "全部正确" : "有错误"} · 已提交
          </p>
        )}
        {submitted ? (
          <button
            type="button"
            onClick={redo}
            className="inline-flex items-center gap-1 rounded-control border border-line px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-ink"
          >
            <RotateCcw className="size-3" aria-hidden />
            重做
          </button>
        ) : (
          <span className="text-xs text-subtle" aria-live="polite">
            已选 {chosen.size} / {block.segments.length} 段
          </span>
        )}
      </div>

      {submitted ? (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <p className="text-xs text-subtle">解析</p>
          <RichParagraphs paragraphs={block.explanation} />
        </div>
      ) : null}
    </section>
  );
}
