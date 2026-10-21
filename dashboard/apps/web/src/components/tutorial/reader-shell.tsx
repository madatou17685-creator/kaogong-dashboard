import type { ReactNode } from "react";
import type { TutorialIndex, TutorialIndexPage } from "@kg/tutorial";
import { Outline } from "@/components/tutorial/outline";
import { PageNav } from "@/components/tutorial/page-nav";

/**
 * 阅读器外壳（T9.3）
 *
 * 布局（任务书 §8.8）：
 *   ≥1280  目录 240px | 正文 max 860px | 页内导航 200px
 *   ≥1024  目录 + 正文
 *   <1024  正文；目录收进 <details>，页内导航放正文下方
 *
 * 正文由页面作为 children 传入（T9.4/T9.5 起为 BlockRenderer 输出）。
 */
export function ReaderShell({
  index,
  currentPageId,
  prev,
  next,
  children,
}: {
  index: TutorialIndex;
  currentPageId: string;
  prev: TutorialIndexPage | null;
  next: TutorialIndexPage | null;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[240px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,860px)_200px]">
      <aside className="hidden min-w-0 lg:block">
        <div className="sticky top-20 rounded-card border border-line bg-surface p-3">
          <Outline index={index} currentPageId={currentPageId} />
        </div>
      </aside>

      <div className="min-w-0">
        <details className="mb-4 rounded-card border border-line bg-surface lg:hidden">
          <summary className="cursor-pointer px-3 py-2 text-xs text-muted">
            目录（{index.pages.length}/{index.totalOutlinePages} 页）
          </summary>
          <div className="border-t border-line p-3">
            <Outline index={index} currentPageId={currentPageId} />
          </div>
        </details>

        <article className="min-w-0 space-y-4">{children}</article>

        <PageNav
          prev={prev}
          next={next}
          className="mt-6 xl:hidden"
          orientation="horizontal"
        />
      </div>

      <aside className="hidden min-w-0 xl:block">
        <div className="sticky top-20 space-y-3">
          <p className="text-xs font-semibold text-ink">本页位置</p>
          <PageNav prev={prev} next={next} orientation="vertical" />
        </div>
      </aside>
    </div>
  );
}
