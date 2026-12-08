"use client";

import { useMemo } from "react";
import { diffShenlunDrafts } from "@/lib/shenlun2-diff";
import { cn } from "@/lib/cn";

export function RevisionDiffPanel({
  beforeText,
  afterText,
  beforeLabel,
  afterLabel,
}: {
  beforeText: string;
  afterText: string;
  beforeLabel: string;
  afterLabel: string;
}) {
  const diff = useMemo(
    () => diffShenlunDrafts(beforeText, afterText),
    [beforeText, afterText],
  );

  return (
    <section
      data-shenlun-diff-view
      className="space-y-2.5 rounded-card border border-accent/40 bg-surface p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
        <span className="font-semibold text-ink">
          逐字修订 Diff（{beforeLabel} → {afterLabel}）
        </span>
        <div className="flex flex-wrap items-center gap-3 num">
          <span className="text-muted">
            {diff.beforeChars} → {diff.afterChars} 字（
            <strong
              className={
                diff.charDelta <= 0 ? "text-positive" : "text-warning"
              }
            >
              {diff.charDelta > 0 ? `+${diff.charDelta}` : diff.charDelta} 字
            </strong>
            ）
          </span>
          <span className="text-positive">+{diff.insertedChars}</span>
          <span className="text-negative">-{diff.deletedChars}</span>
        </div>
      </div>

      <p className="whitespace-pre-wrap rounded-control border border-line bg-surface-2/40 p-3 text-[13.5px] leading-7 text-ink">
        {diff.segments.map((seg, idx) => {
          if (seg.kind === "equal") {
            return <span key={idx}>{seg.text}</span>;
          }
          if (seg.kind === "insert") {
            return (
              <ins
                key={idx}
                className={cn(
                  "rounded-control bg-positive/20 px-0.5 text-positive no-underline",
                )}
              >
                {seg.text}
              </ins>
            );
          }
          return (
            <del
              key={idx}
              className="rounded-control bg-negative/15 px-0.5 text-negative/85 line-through"
            >
              {seg.text}
            </del>
          );
        })}
      </p>
    </section>
  );
}
