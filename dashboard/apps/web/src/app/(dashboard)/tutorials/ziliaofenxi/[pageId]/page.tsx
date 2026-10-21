import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { EmptyState } from "@/components/states";
import { BlockRenderer } from "@/components/tutorial/block-renderer";
import { ReaderShell } from "@/components/tutorial/reader-shell";
import { ReaderToolbar } from "@/components/tutorial/reader-toolbar";
import { RichParagraph } from "@/components/tutorial/rich-text";
import { TutorialProgressProvider } from "@/components/tutorial/use-tutorial-progress";
import { countQuestions, getPageNeighbours } from "@kg/tutorial";
import {
  formatFetchedAt,
  getTutorialIndex,
  getTutorialPage,
} from "@/lib/tutorial";

export const metadata: Metadata = {
  title: "资料分析（小P）· 教程 · 考公仪表盘",
};

// 动态 pageId 无法在构建期得知；允许该段阻塞在服务端渲染。
export const instant = false;

function BackLink() {
  return (
    <Link
      href="/tutorials"
      className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
    >
      <ArrowLeft className="size-3.5" aria-hidden />
      教程列表
    </Link>
  );
}

function MissingPage({ pageId }: { pageId: string }) {
  return (
    <div className="space-y-4">
      <BackLink />
      <section className="rounded-card border border-line bg-surface p-5">
        <EmptyState
          title={`这一页还没有导入：${pageId}`}
          description={
            <span>
              目录里有这一页，但本地快照缺少文件。运行{" "}
              <code className="text-muted">
                npm run tutorial:import -- --page {pageId}
              </code>{" "}
              补齐，或 <code className="text-muted">--all</code> 全量抓取。
            </span>
          }
        />
      </section>
    </div>
  );
}

export default async function TutorialPage({
  params,
}: {
  params: Promise<{ pageId: string }>;
}) {
  await io();

  const { pageId } = await params;
  const index = getTutorialIndex();

  if (!index) {
    return (
      <div className="space-y-4">
        <BackLink />
        <section className="rounded-card border border-line bg-surface p-5">
          <EmptyState
            title="教程内容尚未导入"
            description="运行 npm run tutorial:import -- --all 后再回到本页。"
          />
        </section>
      </div>
    );
  }

  const outlinePage = index.outlinePages.find((page) => page.id === pageId);
  if (!outlinePage || outlinePage.accessible === false) notFound();

  const page = getTutorialPage(pageId);
  if (!page) return <MissingPage pageId={pageId} />;

  const questions = countQuestions(page);
  const questionBlockIds = page.blocks
    .filter((block) => block.type === "example-reveal")
    .map((block) => block.id);
  const { prev, next } = getPageNeighbours(index, pageId);
  const outlinePosition =
    index.outlinePages.findIndex((entry) => entry.id === pageId) + 1;

  return (
    <div className="space-y-4">
      <BackLink />

      <TutorialProgressProvider>
        <ReaderShell
          index={index}
          currentPageId={pageId}
          prev={prev}
          next={next}
        >
          <ReaderToolbar
            pageId={pageId}
            questionBlockIds={questionBlockIds}
            totalPages={index.totalOutlinePages}
          />

          <header className="space-y-2">
          <p className="text-[11px] text-subtle">
            资料分析（小P） · 第 {outlinePosition} / {index.totalOutlinePages} 页
          </p>
          <h1 className="break-words text-xl font-semibold tracking-tight">
            {page.title}
          </h1>
          {page.subtitle ? (
            <p className="text-sm leading-6 text-muted">{page.subtitle}</p>
          ) : null}
          <p className="text-[11px] tabular-nums text-subtle">
            {page.blocks.length} 块 · {questions} 题 · 快照{" "}
            {formatFetchedAt(index.fetchedAt)}
          </p>
        </header>

        {page.intro && page.intro.length > 0 ? (
          <div className="rounded-card border border-line bg-surface px-4 py-3">
            <RichParagraph tokens={page.intro} />
          </div>
        ) : null}

        {(() => {
          const blockIds = new Set(page.blocks.map((block) => block.id));
          const navItems = (page.sectionNav?.items ?? []).filter((item) =>
            blockIds.has(item.targetBlockId),
          );
          if (navItems.length === 0) return null;
          return (
            <nav
              aria-label={page.sectionNav?.title ?? "本页导航"}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-line py-2 text-[11px]"
            >
              <span className="text-subtle">
                {page.sectionNav?.title ?? "本页导航"}
              </span>
              {navItems.map((item) => (
                <a
                  key={item.id}
                  href={`#tutorial-block-${item.targetBlockId}`}
                  className="text-muted underline decoration-line underline-offset-4 hover:text-accent"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          );
        })()}

        {page.blocks.map((block) => (
          <BlockRenderer key={block.id} block={block} />
        ))}

        <footer className="border-t border-line pt-3 text-[11px] leading-5 text-subtle">
          内容来源：上岸啦公考学习平台「资料分析（小P）」，仅供个人学习使用。
        </footer>
        </ReaderShell>
      </TutorialProgressProvider>
    </div>
  );
}
