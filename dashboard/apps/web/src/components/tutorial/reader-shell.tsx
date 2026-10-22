import type { ReactNode } from "react";
import type { TutorialIndex, TutorialIndexPage } from "@kg/tutorial";
import { Outline, type OutlineChapterBadge } from "@/components/tutorial/outline";
import { MobileOutlineDrawer } from "@/components/tutorial/mobile-outline-drawer";
import { PageNav } from "@/components/tutorial/page-nav";

/**
 * 阅读器外壳（T9.3）
 *
 * 布局（任务书 §8.8）：
 *   ≥1280  目录 220px | 正文（≥760px @1440） | 页内导航 180px
 *   ≥1024  目录 + 正文
 *   <1024  正文；目录收进 <details>，页内导航放正文下方
 *
 * xl 用 -mx-8 抵消仪表盘主区 32px 内边距，换取正文宽度；
 * 目录不隐藏。
 */
export function ReaderShell({
  index,
  currentPageId,
  basePath,
  prev,
  next,
  chapterBadges = {},
  children,
}: {
  index: TutorialIndex;
  currentPageId: string;
  basePath: string;
  prev: TutorialIndexPage | null;
  next: TutorialIndexPage | null;
  chapterBadges?: Record<string, OutlineChapterBadge[]>;
  children: ReactNode;
}) {
  return (
    <div className="reader-grid grid min-w-0 gap-6 lg:grid-cols-[220px_minmax(0,1fr)] xl:-mx-8 xl:grid-cols-[220px_minmax(0,1fr)_180px] xl:gap-3">
      <aside data-reader-chrome className="hidden min-w-0 lg:block">
        <div className="sticky top-20 rounded-card border border-line bg-surface p-3">
          <Outline
            index={index}
            currentPageId={currentPageId}
            basePath={basePath}
            chapterBadges={chapterBadges}
          />
        </div>
      </aside>

      <div className="min-w-0">
        <MobileOutlineDrawer
          index={index}
          currentPageId={currentPageId}
          basePath={basePath}
          chapterBadges={chapterBadges}
        />

        <article className="min-w-0 space-y-4">{children}</article>

        <PageNav
          prev={prev}
          next={next}
          basePath={basePath}
          className="mt-6 xl:hidden"
          orientation="horizontal"
        />
      </div>

      <aside data-reader-chrome className="hidden min-w-0 xl:block">
        <div className="sticky top-20 space-y-3">
          <p className="text-xs font-semibold text-ink">本页位置</p>
          <PageNav
            prev={prev}
            next={next}
            basePath={basePath}
            orientation="vertical"
          />
        </div>
      </aside>
    </div>
  );
}
