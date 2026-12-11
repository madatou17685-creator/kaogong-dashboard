"use client";

import { useMemo, useState } from "react";
import { Columns2, Diff } from "lucide-react";
import type { MethodDraftDiffBlock } from "@kg/tutorial/shenlun-method";
import { diffShenlunDrafts } from "@/lib/shenlun2-diff";
import { cn } from "@/lib/cn";

export function DraftCompressionDiff({
  block,
}: {
  block: MethodDraftDiffBlock;
}) {
  const [view, setView] = useState<"diff" | "split">("diff");

  const diff = useMemo(
    () => diffShenlunDrafts(block.beforeText, block.afterText),
    [block.beforeText, block.afterText],
  );

  return (
    <section
      data-method-block="draft-diff"
      className="rounded-card border border-line bg-surface"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-2xs text-subtle">
            <span className="font-mono uppercase tracking-wider text-mark">
              红笔精修演练
            </span>
            <span>·</span>
            <span>{block.wordLimitNote}</span>
          </div>
          <h3 className="text-sm font-semibold text-ink">{block.title}</h3>
          {block.subtitle && (
            <p className="text-xs leading-5 text-muted">{block.subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-control border border-line bg-surface-2 px-2.5 py-1 text-2xs num">
            <span className="text-muted">一稿 {diff.beforeChars} 字</span>
            <span className="text-subtle">→</span>
            <span className="font-semibold text-positive">
              二稿 {diff.afterChars} 字
            </span>
            <span
              className={cn(
                "rounded-control px-1 py-0.5 font-semibold",
                diff.charDelta <= 0
                  ? "bg-positive/15 text-positive"
                  : "bg-mark/15 text-mark",
              )}
            >
              {diff.charDelta > 0 ? `+${diff.charDelta}` : diff.charDelta} 字
            </span>
          </div>

          <div
            role="group"
            aria-label="对比视图"
            className="inline-flex rounded-control border border-line bg-surface-2 p-0.5 text-2xs"
          >
            <button
              type="button"
              onClick={() => setView("diff")}
              className={cn(
                "inline-flex items-center gap-1 rounded-control px-2.5 py-1 font-medium transition-colors",
                view === "diff"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              <Diff className="size-3" />
              红笔 Diff
            </button>
            <button
              type="button"
              onClick={() => setView("split")}
              className={cn(
                "inline-flex items-center gap-1 rounded-control px-2.5 py-1 font-medium transition-colors",
                view === "split"
                  ? "bg-riso-butter font-bold text-riso-ink"
                  : "text-muted hover:text-ink",
              )}
            >
              <Columns2 className="size-3" />
              双栏对照
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-4 px-4 py-4">
        {view === "diff" ? (
          <div className="space-y-2">
            <div className="rounded-card border border-line bg-surface-2 px-4 py-3.5 text-[14px] leading-7 text-ink">
              {diff.segments.map((seg, idx) => {
                if (seg.kind === "equal") {
                  return <span key={idx}>{seg.text}</span>;
                }
                if (seg.kind === "delete") {
                  return (
                    <del
                      key={idx}
                      className="rounded-control bg-negative/12 px-0.5 text-negative/90 line-through decoration-negative/70"
                    >
                      {seg.text}
                    </del>
                  );
                }
                return (
                  <ins
                    key={idx}
                    className="rounded-control bg-positive/15 px-0.5 font-medium text-positive no-underline"
                  >
                    {seg.text}
                  </ins>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-3 text-2xs text-subtle num">
              <span className="text-negative">
                红线删除 {diff.deletedChars} 字（空帽/过程/冗余修饰）
              </span>
              <span className="text-positive">
                绿底新增/改写 {diff.insertedChars} 字（规范词与关键踩分）
              </span>
            </div>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-card border border-negative/30 bg-negative/5 p-3.5">
              <p className="mb-2 text-2xs font-semibold text-negative">
                {block.beforeLabel}（{diff.beforeChars} 字）
              </p>
              <p className="text-xs leading-6 text-muted">{block.beforeText}</p>
            </div>
            <div className="rounded-card border border-positive/35 bg-positive/5 p-3.5">
              <p className="mb-2 text-2xs font-semibold text-positive">
                {block.afterLabel}（{diff.afterChars} 字）
              </p>
              <p className="text-xs leading-6 text-ink">{block.afterText}</p>
            </div>
          </div>
        )}

        <div className="grid gap-2 sm:grid-cols-2">
          {block.cuts.map((cut) => (
            <div
              key={cut.step}
              className="rounded-control border border-line bg-surface-2/50 px-3 py-2 text-xs leading-5"
            >
              <span className="font-semibold text-ink">{cut.step}：</span>
              <span className="text-muted">{cut.detail}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
