"use client";

import { useState } from "react";
import type {
  EssayAnatomyDimension,
  MethodEssayAnatomyBlock,
} from "@kg/tutorial/shenlun-method";
import { cn } from "@/lib/cn";

const DIMENSIONS: ReadonlyArray<{
  key: EssayAnatomyDimension;
  label: string;
}> = [
  { key: "thesis", label: "① 审题与总论点" },
  { key: "opening", label: "② 开头结构" },
  { key: "subpoints", label: "③ 分论点句式" },
  { key: "evidence", label: "④ 事例与机理回扣" },
  { key: "ending", label: "⑤ 结尾呼应" },
];

export function EssayAnatomyViewer({
  block,
}: {
  block: MethodEssayAnatomyBlock;
}) {
  const [activeDim, setActiveDim] = useState<EssayAnatomyDimension>("thesis");
  const [activeNote, setActiveNote] = useState<string | null>(null);

  return (
    <section
      data-method-block="essay-anatomy"
      className="rounded-card border border-line bg-surface"
    >
      <div className="space-y-3 border-b border-line px-4 py-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="font-mono text-2xs uppercase tracking-wider text-accent">
              大作文五维交互透视
            </p>
            <h3 className="mt-0.5 text-sm font-semibold text-ink">
              {block.title}
            </h3>
          </div>
          <span className="rounded-control border border-line bg-surface-2 px-2 py-0.5 text-2xs text-muted">
            {block.themeTypeLabel}
          </span>
        </div>

        {/* 五维切换条 */}
        <div className="flex flex-wrap gap-1.5">
          {DIMENSIONS.map((dim) => {
            const active = dim.key === activeDim;
            return (
              <button
                key={dim.key}
                type="button"
                onClick={() => {
                  setActiveDim(dim.key);
                  setActiveNote(null);
                }}
                className={cn(
                  "rounded-control border px-2.5 py-1 text-xs font-medium transition-colors",
                  active
                    ? "border-mark/60 bg-mark/15 text-mark"
                    : "border-line bg-surface-2/50 text-muted hover:text-ink",
                )}
              >
                {dim.label}
              </button>
            );
          })}
        </div>

        <p className="rounded-control border border-mark/35 bg-mark/5 px-3 py-2 text-xs leading-5 text-ink">
          <span className="font-semibold text-mark">本维要点：</span>
          {block.dimensionSummaries[activeDim]}
        </p>
      </div>

      <div className="space-y-3 px-4 py-4">
        <div className="rounded-card border border-line bg-surface-2 px-4 py-4">
          <h4 className="mb-3 text-center font-display text-base font-semibold text-ink">
            {block.essayTitle}
          </h4>
          <div className="space-y-3">
            {block.paragraphs.map((para) => (
              <div key={para.id} className="space-y-1">
                <span className="inline-block rounded-control bg-surface-2 px-1.5 py-0.5 font-mono text-2xs text-subtle">
                  {para.roleLabel}
                </span>
                <p className="text-[14px] leading-7 text-ink">
                  {para.sentences.map((s, idx) => {
                    const matched = s.dimension === activeDim;
                    if (!matched) {
                      return (
                        <span key={idx} className="text-muted/80">
                          {s.text}
                        </span>
                      );
                    }
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveNote(s.note ?? null)}
                        className="inline cursor-pointer rounded-control bg-mark/20 px-0.5 text-left font-medium text-ink underline decoration-mark/70 decoration-2 underline-offset-4 hover:bg-mark/30"
                      >
                        {s.text}
                      </button>
                    );
                  })}
                </p>
              </div>
            ))}
          </div>
        </div>

        {activeNote ? (
          <div className="rounded-control border border-accent/40 bg-accent/5 px-3 py-2 text-xs leading-5 text-ink">
            <span className="font-semibold text-accent">句子批注：</span>
            {activeNote}
          </div>
        ) : (
          <p className="text-2xs text-subtle">
            提示：点击上方高亮句子可查看逐句技法批注；来源：{block.sourceLabel}
          </p>
        )}
      </div>
    </section>
  );
}
