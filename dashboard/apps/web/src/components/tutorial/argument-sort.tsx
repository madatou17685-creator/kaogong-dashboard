"use client";

import { useState } from "react";
import type {
  RawArgumentSortBlock,
  RawRichParagraph,
} from "@kg/tutorial/argument-blocks";
import {
  decodeAssignments,
  encodeAssignments,
  scoreAssignments,
} from "@kg/tutorial/argument-blocks";
import { Check, RotateCcw, X } from "lucide-react";
import {
  RichParagraphs,
  RichText,
} from "@/components/tutorial/rich-text";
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

/**
 * 论证分类互动（M12.3）
 *
 * 2–8 项点入 2–4 个桶；全部归类后提交。
 * 提交后逐项显示正确桶、对错与 note；进度写入 localStorage 的 answers。
 */
export function ArgumentSortBlock({ block }: { block: RawArgumentSortBlock }) {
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
  const complete = block.items.every((item) => chosen.has(item.id));
  const correct = saved?.correct ?? false;
  const bucketLabels = new Map(
    block.buckets.map((bucket) => [bucket.id, bucket.label]),
  );

  const choose = (itemId: string, bucketId: string) => {
    if (submitted) return;
    setPending((current) => ({ ...current, [itemId]: bucketId }));
  };

  const submit = () => {
    if (submitted || !complete) return;
    const assignments = block.items.map(
      (item) => [item.id, chosen.get(item.id) ?? ""] as [string, string],
    );
    const expected = Object.fromEntries(
      block.items.map((item) => [item.id, item.bucket]),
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

  const bucketClass = (itemId: string, bucketId: string): string => {
    const picked = chosen.get(itemId);
    const item = block.items.find((candidate) => candidate.id === itemId);
    if (submitted) {
      if (bucketId === item?.bucket) {
        return "border-positive/50 bg-positive/10 text-positive";
      }
      if (bucketId === picked) {
        return "border-negative/50 bg-negative/10 text-negative";
      }
      return "border-line bg-surface opacity-60";
    }
    if (bucketId === picked) {
      return "border-accent/60 bg-accent/10 text-accent";
    }
    return "border-line bg-surface hover:border-accent/40 hover:bg-surface-2";
  };

  return (
    <section className="rounded-card border border-line bg-surface p-4">
      <header className="space-y-1">
        <p className="text-xs text-subtle">
          分类互动 · {block.items.length} 项 / {block.buckets.length} 个桶
        </p>
        {block.title ? (
          <h3 className="text-sm font-medium text-ink">{block.title}</h3>
        ) : null}
        {block.prompt ? (
          <p className="text-[12px] leading-5 text-muted">{block.prompt}</p>
        ) : null}
      </header>

      <div className="mt-3 space-y-3">
        {block.items.map((item, index) => {
          const picked = chosen.get(item.id);
          const itemCorrect = picked === item.bucket;
          return (
            <div
              key={item.id}
              className={cn(
                "rounded-control border px-3 py-2.5",
                submitted
                  ? itemCorrect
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
                    value={item.text}
                    className="text-[13.5px] leading-[1.8] text-ink"
                  />
                </div>
                {submitted ? (
                  itemCorrect ? (
                    <Check className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden />
                  ) : (
                    <X className="mt-0.5 size-4 shrink-0 text-negative" aria-hidden />
                  )
                ) : null}
              </div>

              <div
                role="group"
                aria-label={`第 ${index + 1} 项归类`}
                className="mt-2 flex flex-wrap gap-1.5"
              >
                {block.buckets.map((bucket) => (
                  <button
                    key={bucket.id}
                    type="button"
                    onClick={() => choose(item.id, bucket.id)}
                    disabled={submitted}
                    aria-pressed={picked === bucket.id}
                    className={cn(
                      "rounded-control border px-2.5 py-1 text-xs whitespace-nowrap transition-colors disabled:cursor-default",
                      bucketClass(item.id, bucket.id),
                    )}
                  >
                    {bucket.label}
                  </button>
                ))}
              </div>

              {submitted ? (
                <div className="mt-1.5 space-y-1">
                  <p className="text-xs text-muted">
                    正确桶：{bucketLabels.get(item.bucket) ?? item.bucket}
                    {picked && picked !== item.bucket
                      ? ` · 你选的是 ${bucketLabels.get(picked) ?? picked}`
                      : ""}
                  </p>
                  {item.note ? (
                    <div className="border-l border-line pl-2 text-[12px] leading-5 text-muted">
                      <BlockText
                        value={item.note}
                        className="text-[12px] leading-5 text-muted"
                      />
                    </div>
                  ) : null}
                </div>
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
            提交分类
          </button>
        ) : (
          <p
            className={cn(
              "text-xs font-medium",
              correct ? "text-positive" : "text-negative",
            )}
            aria-live="polite"
          >
            {correct ? "全部分类正确" : "有错误"} · 已提交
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
            已归类 {chosen.size} / {block.items.length} 项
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
