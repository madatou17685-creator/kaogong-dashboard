import type { ReactNode } from "react";
import type { TutorialIndex, TutorialIndexPage } from "@kg/tutorial";
import { Outline, type OutlineChapterBadge } from "@/components/tutorial/outline";
import { PageNav } from "@/components/tutorial/page-nav";
import { ReaderMobileBar } from "@/components/tutorial/reader-mobile-bar";
import {
  SectionRail,
  type SectionNavItem,
} from "@/components/tutorial/section-rail";
import {
  SourceRail,
  type SourceRailPage,
} from "@/components/tutorial/source-rail";
import type { PageGuidedStatusInput } from "@/components/tutorial/page-learning-status";
import type { TutorialLearningBlock } from "@/lib/tutorial-learning";

/**
 * 阅读器外壳（T9.3 / M15.4）
 *
 * 布局（任务书 §8.8 的可读性优先变体）：
 *   ≥1536  目录 260px | 正文 max 860px | 小节导航 180px
 *   ≥1280  目录 260px + 正文；小节导航放正文下方
 *   ≥1024  目录 220px + 正文；小节导航放正文下方
 *   <1024  正文；目录收进移动抽屉，小节导航放正文下方
 *
 * 1280 起目录加宽到 260px：220px 下 16 字 CJK 标题必然折行（实测 194px
 * 可用宽度，标题 171.8px + 页码/状态列）。正文仍以 max-w-860 封顶；
 * 右栏只在 ≥1536 出现，避免三栏把中间正文压到 616–800px。
 */
export function ReaderShell({
  index,
  currentPageId,
  basePath,
  prev,
  next,
  chapterBadges = {},
  sectionNavItems,
  sourcePages = [],
  interactiveBlocks,
  emptyStatusLabel,
  guided = null,
  compactOutline = false,
  wide = false,
  children,
}: {
  index: TutorialIndex;
  currentPageId: string;
  basePath: string;
  prev: TutorialIndexPage | null;
  next: TutorialIndexPage | null;
  chapterBadges?: Record<string, OutlineChapterBadge[]>;
  sectionNavItems: SectionNavItem[];
  /** 本页 pdf-page 块；只在右栏显示，不参与学习记录。 */
  sourcePages?: SourceRailPage[];
  interactiveBlocks: TutorialLearningBlock[];
  emptyStatusLabel?: string;
  /** 方法论带做投影；右栏本页状态与顶部工具栏共用同一份状态。 */
  guided?: PageGuidedStatusInput | null;
  /** 仅 shenlun-fangfa：1024–1279 收进抽屉，1280 起恢复 220px 目录。 */
  compactOutline?: boolean;
  /** 含带做/工作台的方法页：正文放宽，普通块仍限制 860px。 */
  wide?: boolean;
  children: ReactNode;
}) {
  const gridClass = compactOutline
    ? "reader-grid grid min-w-0 gap-6 lg:grid-cols-1 xl:grid-cols-[260px_minmax(0,1fr)] 2xl:grid-cols-[260px_minmax(0,1fr)_180px] 2xl:gap-3"
    : "reader-grid grid min-w-0 gap-6 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)] 2xl:grid-cols-[260px_minmax(0,1fr)_180px] 2xl:gap-3";
  return (
    <div className={gridClass}>
      <aside
        id="tutorial-outline"
        data-reader-chrome
        data-reader-outline
        data-compact-outline={compactOutline ? "true" : undefined}
        className={`min-w-0 ${compactOutline ? "hidden xl:block" : "hidden lg:block"}`}
      >
        <div className="sticky top-16 max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain rounded-card border border-line bg-surface p-3 [scrollbar-gutter:stable]">
          <Outline
            index={index}
            currentPageId={currentPageId}
            basePath={basePath}
            chapterBadges={chapterBadges}
          />
        </div>
      </aside>

      <div className="min-w-0">
        <div
          className={`reader-mobile-pad mx-auto w-full ${
            wide ? "max-w-[1180px]" : "max-w-[860px]"
          }`}
        >
          <article className="min-w-0 space-y-5">{children}</article>

          <PageNav
            prev={prev}
            next={next}
            basePath={basePath}
            className="mt-6 2xl:hidden"
            orientation="horizontal"
          />
        </div>
      </div>

      <aside data-reader-chrome className="hidden min-w-0 2xl:block">
        <div className="sticky top-16 max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain">
          <SourceRail pages={sourcePages} />
          <SectionRail
            pageId={currentPageId}
            basePath={basePath}
            sectionNavItems={sectionNavItems}
            interactiveBlocks={interactiveBlocks}
            emptyStatusLabel={emptyStatusLabel}
            guided={guided}
            prev={prev}
            next={next}
          />
        </div>
      </aside>

      <ReaderMobileBar
        index={index}
        currentPageId={currentPageId}
        basePath={basePath}
        prevPageId={prev?.id ?? null}
        nextPageId={next?.id ?? null}
        chapterBadges={chapterBadges}
        interactiveBlocks={interactiveBlocks}
        compactOutline={compactOutline}
      />
    </div>
  );
}
