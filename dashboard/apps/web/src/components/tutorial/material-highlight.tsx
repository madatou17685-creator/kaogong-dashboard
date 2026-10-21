"use client";

import { useEffect, useRef, useState } from "react";
import type { RawMaterialHighlightBlock } from "@kg/tutorial";
import {
  HighlightedParagraph,
  HighlightedRichText,
} from "@/components/tutorial/hint-highlight-context";
import { cn } from "@/lib/cn";

/**
 * 材料定位（T9.7）
 *
 * - 段落 token 的 markerId 渲染为 sup 彩色角标
 * - 点题号：滚动到第一个 marker，并高亮同 id 段落 2 秒
 * - 点段落：滚动到对应题号卡片
 * - 无 JS 时角标与正文仍可读
 */

const TONE_CLASSES: Record<string, string> = {
  rose: "border-negative/40 bg-negative/10 text-negative",
  red: "border-negative/40 bg-negative/10 text-negative",
  green: "border-positive/40 bg-positive/10 text-positive",
  lime: "border-positive/40 bg-positive/10 text-positive",
  blue: "border-accent/40 bg-accent/10 text-accent",
  cyan: "border-accent/40 bg-accent/10 text-accent",
  teal: "border-accent/40 bg-accent/10 text-accent",
  purple: "border-warning/40 bg-warning/10 text-warning",
  amber: "border-warning/40 bg-warning/10 text-warning",
  orange: "border-warning/40 bg-warning/10 text-warning",
};

function firstMarkerId(paragraph: RawMaterialHighlightBlock["paragraphs"][number]): string | null {
  for (const token of paragraph.content) {
    if (token.markerId) return token.markerId;
  }
  return null;
}

export function MaterialHighlightBlock({
  block,
}: {
  block: RawMaterialHighlightBlock;
}) {
  const [activeMarker, setActiveMarker] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const root = useRef<HTMLElement | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const flash = (markerId: string) => {
    setActiveMarker(markerId);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setActiveMarker(null), 2000);
  };

  const focusMarker = (markerId: string) => {
    const marker = root.current?.querySelector<HTMLElement>(
      `[data-marker-id="${markerId}"]`,
    );
    marker?.scrollIntoView({ block: "center" });
    flash(markerId);
  };

  const focusControl = (markerId: string) => {
    const control = root.current?.querySelector<HTMLElement>(
      `[data-control-id="${markerId}"]`,
    );
    control?.scrollIntoView({ block: "center" });
    flash(markerId);
  };

  const markerOptions = {
    activeMarkerId: activeMarker,
    onMarkerClick: focusControl,
  };

  return (
    <section
      ref={root}
      className="rounded-card border border-line bg-surface p-4"
    >
      {block.title ? (
        <h2 className="text-base font-semibold tracking-tight text-ink">
          {block.title}
        </h2>
      ) : null}

      <div className="mt-2 space-y-2.5">
        {block.paragraphs.map((paragraph) => {
          const markerId = firstMarkerId(paragraph);
          return (
            <div
              key={paragraph.id}
              onClick={(event) => {
                if ((event.target as HTMLElement).closest("button")) return;
                if (markerId) focusControl(markerId);
              }}
            >
              <HighlightedParagraph
                tokens={paragraph.content}
                marker={markerOptions}
                className="text-[15px] leading-[1.9]"
              />
            </div>
          );
        })}
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {block.controls.map((control) => {
          const tone =
            TONE_CLASSES[control.tone] ??
            "border-accent/40 bg-accent/10 text-accent";
          return (
            <button
              key={control.id}
              type="button"
              data-control-id={control.id}
              onClick={() => focusMarker(control.id)}
              aria-pressed={activeMarker === control.id}
              className={cn(
                "flex min-w-0 gap-2 rounded-[6px] border px-2.5 py-2 text-left transition-colors hover:bg-surface-2",
                tone,
                activeMarker === control.id ? "ring-2 ring-accent/30" : "",
              )}
            >
              <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-[4px] border border-line bg-surface-2 text-[11px] font-medium tabular-nums">
                {control.label}
              </span>
              <span className="min-w-0 flex-1 text-[13px] leading-[1.8] text-ink">
                <HighlightedRichText tokens={control.content} />
              </span>
            </button>
          );
        })}
      </div>

      {block.footer ? (
        <p className="mt-3 border-t border-line pt-2 text-[11px] leading-5 text-muted">
          <HighlightedRichText tokens={block.footer} />
        </p>
      ) : null}
    </section>
  );
}
