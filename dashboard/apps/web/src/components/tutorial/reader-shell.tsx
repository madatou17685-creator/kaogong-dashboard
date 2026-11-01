import type { ReactNode } from "react";
import type { TutorialIndex, TutorialIndexPage } from "@kg/tutorial";
import { Outline, type OutlineChapterBadge } from "@/components/tutorial/outline";
import { PageNav } from "@/components/tutorial/page-nav";
import {
  SectionRail,
  type SectionNavItem,
} from "@/components/tutorial/section-rail";
import type { TutorialLearningBlock } from "@/lib/tutorial-learning";

/**
 * 阅读器外壳（T9.3 / M15.4）
 *
 * 布局（任务书 §8.8 的可读性优先变体）：
 *   ≥1536  目录 220px | 正文 max 860px | 小节导航 180px
 *   ≥1024  目录 + 正文；小节导航放正文下方
 *   <1024  正文；目录收进移动抽屉，小节导航放正文下方
 *
 * 右栏不在 1280–1535 出现：三栏会把这个区间的正文压到 616–800px；
 * 正文列 max-w-860 居中，宽屏不把行宽拉到 1000px 以上。
 */
export function ReaderShell({
  index,
  currentPageId,
  basePath,
  prev,
  next,
  chapterBadges = {},
  sectionNavItems,
  interactiveBlocks,
  emptyStatusLabel,
  children,
}: {
  index: TutorialIndex;
  currentPageId: string;
  basePath: string;
  prev: TutorialIndexPage | null;
  next: TutorialIndexPage | null;
  chapterBadges?: Record<string, OutlineChapterBadge[]>;
  sectionNavItems: SectionNavItem[];
  interactiveBlocks: TutorialLearningBlock[];
  emptyStatusLabel?: string;
  children: ReactNode;
}) {
  return (
    <div className="reader-grid grid min-w-0 gap-6 lg:grid-cols-[220px_minmax(0,1fr)] 2xl:grid-cols-[220px_minmax(0,1fr)_180px] 2xl:gap-3">
      <aside
        id="tutorial-outline"
        data-reader-chrome
        data-reader-outline
        className="hidden min-w-0 lg:block"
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
        <div className="mx-auto w-full max-w-[860px]">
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
        <div className="sticky top-16">
          <SectionRail
            pageId={currentPageId}
            basePath={basePath}
            sectionNavItems={sectionNavItems}
            interactiveBlocks={interactiveBlocks}
            emptyStatusLabel={emptyStatusLabel}
            prev={prev}
            next={next}
          />
        </div>
      </aside>
    </div>
  );
}
