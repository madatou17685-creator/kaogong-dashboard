"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Eye, Highlighter, ScanSearch } from "lucide-react";
import type {
  MaterialAnatomySegment,
  MethodMaterialAnatomyBlock,
} from "@kg/tutorial/shenlun-method";
import { cn } from "@/lib/cn";

type ViewMode = "raw" | "signals" | "points";

export function MaterialAnatomyCard({
  block,
}: {
  block: MethodMaterialAnatomyBlock;
}) {
  const [mode, setMode] = useState<ViewMode>("points");
  const [selectedIdx, setSelectedIdx] = useState<number | null>(() => {
    const firstInteresting = block.segments.findIndex(
      (s) => s.role === "point" || s.role === "trap",
    );
    return firstInteresting >= 0 ? firstInteresting : null;
  });

  const selectedSegment: MaterialAnatomySegment | null = (() => {
    if (mode === "raw") return null;
    if (selectedIdx === null) return null;
    const seg = block.segments[selectedIdx] ?? null;
    if (!seg) return null;
    if (mode === "signals" && seg.role !== "signal") return null;
    return seg;
  })();

  const handleSetMode = (nextMode: ViewMode) => {
    setMode(nextMode);
    if (nextMode === "raw") {
      setSelectedIdx(null);
    } else if (nextMode === "signals") {
      const firstSig = block.segments.findIndex((s) => s.role === "signal");
      setSelectedIdx(firstSig >= 0 ? firstSig : null);
    }
  };

  return (
    <section
      data-method-block="material-anatomy"
      className="rounded-card border border-line bg-surface"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-2xs text-subtle">
            <span className="font-mono uppercase tracking-wider text-accent">
              材料解剖
            </span>
            <span>·</span>
            <span>{block.sourceLabel}</span>
          </div>
          <h3 className="text-sm font-semibold text-ink">{block.title}</h3>
          <p className="text-xs leading-5 text-muted">{block.promptSummary}</p>
        </div>

        <div
          role="group"
          aria-label="解剖视角"
          className="inline-flex shrink-0 rounded-control border border-line bg-surface-2 p-0.5 text-2xs"
        >
          <button
            type="button"
            onClick={() => handleSetMode("raw")}
            className={cn(
              "inline-flex items-center gap-1 rounded-control px-2.5 py-1 font-medium transition-colors motion-reduce:transition-none",
              mode === "raw"
                ? "bg-riso-butter font-bold text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            <Eye className="size-3" />
            纯原文
          </button>
          <button
            type="button"
            onClick={() => handleSetMode("signals")}
            className={cn(
              "inline-flex items-center gap-1 rounded-control px-2.5 py-1 font-medium transition-colors motion-reduce:transition-none",
              mode === "signals"
                ? "bg-riso-butter font-bold text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            <Highlighter className="size-3" />
            亮信号词
          </button>
          <button
            type="button"
            onClick={() => handleSetMode("points")}
            className={cn(
              "inline-flex items-center gap-1 rounded-control px-2.5 py-1 font-medium transition-colors motion-reduce:transition-none",
              mode === "points"
                ? "bg-riso-butter font-bold text-riso-ink"
                : "text-muted hover:text-ink",
            )}
          >
            <ScanSearch className="size-3" />
            采分点 vs 陷阱
          </button>
        </div>
      </div>

      {/* 原文区 */}
      <div className="space-y-3 px-4 py-4">
        <div className="rounded-card border border-line bg-surface-2 px-4 py-3.5 text-[14px] leading-7 text-ink">
          {block.segments.map((seg, idx) => {
            const isSignal = seg.role === "signal";
            const isPoint = seg.role === "point";
            const isTrap = seg.role === "trap";
            const clickable =
              mode !== "raw" &&
              (seg.note || seg.tag) &&
              ((mode === "signals" && isSignal) ||
                (mode === "points" && (isPoint || isTrap || isSignal)));

            const highlightClass =
              mode === "raw"
                ? ""
                : mode === "signals"
                  ? isSignal
                    ? "rounded-control bg-mark/20 px-1 py-0.5 font-medium text-ink underline decoration-mark decoration-2 underline-offset-4"
                    : ""
                  : isPoint
                    ? "rounded-control bg-positive/15 px-1 py-0.5 text-ink underline decoration-positive/70 decoration-2 underline-offset-4"
                    : isTrap
                      ? "rounded-control bg-negative/10 px-1 py-0.5 text-muted line-through decoration-negative/60"
                      : isSignal
                        ? "rounded-control bg-mark/15 px-1 py-0.5 font-medium text-ink"
                        : "";

            if (!clickable) {
              return (
                <span key={idx} className={highlightClass}>
                  {seg.text}
                </span>
              );
            }

            const isSelected = selectedIdx === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className={cn(
                  "inline cursor-pointer text-left transition-colors",
                  highlightClass,
                  isSelected && "ring-1 ring-mark/70",
                )}
              >
                {seg.text}
              </button>
            );
          })}
        </div>

        {/* 图例 + 点击点评区 */}
        {mode !== "raw" && (
          <div className="flex flex-wrap items-center gap-3 text-2xs text-subtle">
            {mode === "points" && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block size-2 rounded-[1px] bg-positive/60" />
                  绿底：有效采分点
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block size-2 rounded-[1px] bg-negative/50" />
                  红删线：流程/背景陷阱
                </span>
              </>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2 rounded-[1px] bg-mark/60" />
              黄底：结构信号词（点击高亮句看点评）
            </span>
          </div>
        )}

        {mode !== "raw" && selectedSegment && (selectedSegment.note || selectedSegment.tag) && (
          <div
            className={cn(
              "rounded-control border px-3 py-2.5 text-xs leading-5",
              selectedSegment.role === "point"
                ? "border-positive/40 bg-positive/5"
                : selectedSegment.role === "trap"
                  ? "border-negative/40 bg-negative/5"
                  : "border-mark/40 bg-mark/5",
            )}
          >
            {selectedSegment.tag && (
              <span
                className={cn(
                  "mr-2 inline-block rounded-control px-1.5 py-0.5 text-2xs font-semibold",
                  selectedSegment.role === "point"
                    ? "bg-positive/15 text-positive"
                    : selectedSegment.role === "trap"
                      ? "bg-negative/15 text-negative"
                      : "bg-mark/15 text-mark",
                )}
              >
                {selectedSegment.tag}
              </span>
            )}
            <span className="text-ink">{selectedSegment.note}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs">
          <p className="text-muted">
            <span className="font-semibold text-ink">考场口诀：</span>
            {block.takeaway}
          </p>
          {block.questionKey && (
            <Link
              href={`/shenlun/q/${block.questionKey}`}
              prefetch={false}
              className="inline-flex shrink-0 items-center gap-1 text-2xs font-medium text-accent hover:underline"
            >
              打开原题精练
              <ArrowRight className="size-3" />
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}
