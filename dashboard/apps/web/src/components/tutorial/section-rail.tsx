"use client";

import { useEffect, useState } from "react";
import { PageNav } from "@/components/tutorial/page-nav";
import { PageLearningStatus } from "@/components/tutorial/page-learning-status";
import type { PageGuidedStatusInput } from "@/components/tutorial/page-learning-status";
import type { TutorialIndexPage } from "@kg/tutorial";
import type { TutorialLearningBlock } from "@/lib/tutorial-learning";
import { cn } from "@/lib/cn";

export interface SectionNavItem {
  id: string;
  label: string;
  targetBlockId: string;
}

/**
 * 长页右侧栏（M15.4）
 *
 * ≥1536 显示真实 sectionNav：滚动时高亮当前小节，并提供本页学习状态、
 * 下一未答题与上下页。只在右栏出现，不压缩 1024–1535 的正文。
 */
export function SectionRail({
  pageId,
  basePath,
  sectionNavItems,
  interactiveBlocks,
  prev,
  next,
  emptyStatusLabel,
  guided = null,
}: {
  pageId: string;
  basePath: string;
  sectionNavItems: SectionNavItem[];
  interactiveBlocks: TutorialLearningBlock[];
  prev: TutorialIndexPage | null;
  next: TutorialIndexPage | null;
  emptyStatusLabel?: string;
  /** 与 ReaderToolbar 同一份带做状态，避免右栏还显示旧“无互动”。 */
  guided?: PageGuidedStatusInput | null;
}) {
  const [activeBlockId, setActiveBlockId] = useState<string | null>(
    sectionNavItems[0]?.targetBlockId ?? null,
  );

  useEffect(() => {
    if (sectionNavItems.length === 0) {
      setActiveBlockId(null);
      return;
    }

    let frame = 0;
    const update = () => {
      frame = 0;
      let current = sectionNavItems[0]?.targetBlockId ?? null;
      for (const item of sectionNavItems) {
        const element = document.getElementById(
          `tutorial-block-${item.targetBlockId}`,
        );
        if (!element) continue;
        if (element.getBoundingClientRect().top <= 180) {
          current = item.targetBlockId;
        } else {
          break;
        }
      }
      setActiveBlockId(current);
    };
    const onScroll = () => {
      if (frame === 0) frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pageId, sectionNavItems]);

  return (
    <div data-section-rail className="space-y-3">
      <div>
        <p className="text-xs font-semibold text-ink">本页导航</p>
        {sectionNavItems.length > 0 ? (
          <nav aria-label="本页小节" className="mt-2 space-y-0.5">
            {sectionNavItems.map((item) => {
              const active = item.targetBlockId === activeBlockId;
              return (
                <a
                  key={`${item.id}-${item.targetBlockId}`}
                  href={`#tutorial-block-${item.targetBlockId}`}
                  aria-current={active ? "location" : undefined}
                  className={cn(
                    "block break-words rounded-[4px] px-1.5 py-1 text-[11px] leading-5",
                    active
                      ? "bg-accent/10 text-accent"
                      : "text-muted hover:bg-surface-2 hover:text-ink",
                  )}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>
        ) : (
          <p className="mt-2 text-[11px] text-subtle">本页没有小节导航</p>
        )}
      </div>

      <div className="rounded-card border border-line bg-surface p-2.5">
        <p className="text-[11px] font-semibold text-ink">学习状态</p>
        <PageLearningStatus
          interactiveBlocks={interactiveBlocks}
          className="mt-1.5"
          emptyLabel={emptyStatusLabel}
          guided={guided}
        />
      </div>

      <PageNav
        prev={prev}
        next={next}
        basePath={basePath}
        orientation="vertical"
      />
    </div>
  );
}
