"use client";

import { useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import type { RawChecklistBlock } from "@kg/tutorial";
import { BlockHeading } from "@/components/tutorial/blocks/heading";
import { RichParagraph } from "@/components/tutorial/rich-text";
import { cn } from "@/lib/cn";

/**
 * 可交互自检清单（学完方法收口自查）：
 * 默认全部未勾选，点击逐项自查打勾，不写库、刷新重置。
 */
export function ChecklistBlock({ block }: { block: RawChecklistBlock }) {
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});

  const total = block.items.length;
  const doneCount = block.items.reduce((acc, item, index) => {
    const id = item.id ?? `item-${index}`;
    return checkedIds[id] ? acc + 1 : acc;
  }, 0);
  const allDone = total > 0 && doneCount === total;

  const tone =
    block.variant === "warning"
      ? "border-l-warning"
      : block.variant === "positive"
        ? "border-l-positive"
        : "border-l-accent";

  const toggle = (id: string) => {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section
      className={cn(
        "rounded-card border border-line border-l bg-surface p-4",
        tone,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {block.title ? <BlockHeading>{block.title}</BlockHeading> : <span />}
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "font-mono text-2xs tabular-nums",
              allDone ? "font-medium text-positive" : "text-subtle",
            )}
          >
            已自检 {doneCount} / {total}
          </span>
          {doneCount > 0 ? (
            <button
              type="button"
              onClick={() => setCheckedIds({})}
              title="清空勾选"
              className="inline-flex items-center gap-1 rounded-[4px] border border-line bg-surface-2 px-1.5 py-0.5 text-2xs text-muted hover:text-ink"
            >
              <RotateCcw className="size-3" strokeWidth={1.5} aria-hidden />
              重置
            </button>
          ) : null}
        </div>
      </div>

      <ul className="mt-2.5 space-y-2">
        {block.items.map((item, index) => {
          const itemId = item.id ?? `item-${index}`;
          const isChecked = Boolean(checkedIds[itemId]);
          return (
            <li key={itemId}>
              <button
                type="button"
                role="checkbox"
                aria-checked={isChecked}
                onClick={() => toggle(itemId)}
                className={cn(
                  "flex w-full items-start gap-2.5 rounded-[6px] border px-2.5 py-2 text-left transition-colors",
                  isChecked
                    ? "border-positive/35 bg-positive-soft/35"
                    : "border-line bg-canvas/50 hover:bg-surface-2/60",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[3px] border text-2xs leading-none transition-colors",
                    isChecked
                      ? "border-positive bg-positive text-accent-ink"
                      : "border-line-strong bg-surface text-transparent",
                  )}
                >
                  <Check className="size-3" strokeWidth={1.5} />
                </span>
                <RichParagraph
                  tokens={item.content}
                  className={cn("min-w-0 flex-1", isChecked && "text-muted")}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
