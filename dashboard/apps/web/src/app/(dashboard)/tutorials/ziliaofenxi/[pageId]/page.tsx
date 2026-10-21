import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Panel } from "@/components/panel";
import { EmptyState } from "@/components/states";
import { ReaderShell } from "@/components/tutorial/reader-shell";
import { collectPageStats, countQuestions, getPageNeighbours, summarizeBlockTypes } from "@kg/tutorial";
import {
  blockLabel,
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

  const stats = collectPageStats(page);
  const blockTypes = summarizeBlockTypes(page);
  const questions = countQuestions(page);
  const { prev, next } = getPageNeighbours(index, pageId);
  const outlinePosition =
    index.outlinePages.findIndex((entry) => entry.id === pageId) + 1;

  const metrics = [
    { label: "内容块", value: stats.blocks },
    { label: "例题", value: questions },
    { label: "表格", value: stats.tables },
    { label: "题干表", value: stats.stemTables },
    { label: "公式块", value: stats.formulas },
    { label: "行内分数", value: stats.fractions },
    { label: "hintTerms", value: stats.hintTerms },
    { label: "图片", value: stats.imageSrcs.size },
  ];

  return (
    <div className="space-y-4">
      <BackLink />

      <ReaderShell
        index={index}
        currentPageId={pageId}
        prev={prev}
        next={next}
      >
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
            已导入 {index.pages.length}/{index.totalOutlinePages} 页 · 快照{" "}
            {formatFetchedAt(index.fetchedAt)}
          </p>
        </header>

        <Panel
          title="本页结构"
          description="全部数字来自原始页面 JSON 与 manifest，未做归一化、未写死。"
        >
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {metrics.map((metric) => (
              <div
                key={metric.label}
                className="rounded-[6px] border border-line bg-surface-2 px-3 py-2"
              >
                <dt className="text-[11px] text-subtle">{metric.label}</dt>
                <dd className="mt-1 text-base font-semibold tabular-nums text-ink">
                  {metric.value}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-4 flex flex-wrap gap-1.5 border-t border-line pt-3">
            {blockTypes.map((item) => (
              <span
                key={item.type}
                className="inline-flex items-center gap-1 rounded-[4px] border border-line bg-surface px-1.5 py-0.5 text-[11px] text-muted"
              >
                {blockLabel(item.type)}
                <span className="tabular-nums text-ink">{item.count}</span>
              </span>
            ))}
          </div>
        </Panel>

        {page.sectionNav && page.sectionNav.items.length > 0 ? (
          <Panel
            title={page.sectionNav.title ?? "本页导航"}
            description="原始 sectionNav；锚点跳转在块渲染接入后启用。"
          >
            <ol className="space-y-1 text-sm text-muted">
              {page.sectionNav.items.map((item, position) => (
                <li key={item.id} className="flex gap-2">
                  <span className="w-5 shrink-0 text-right text-[11px] tabular-nums text-subtle">
                    {position + 1}
                  </span>
                  <span className="min-w-0 break-words">{item.label}</span>
                </li>
              ))}
            </ol>
          </Panel>
        ) : null}

        <Panel
          title="正文渲染"
          description="T9.4 接入富文本与 11 个简单块；本轮只验证路由、目录与真实计数。"
        >
          <p className="text-sm leading-6 text-muted">
            外壳、目录、上下页与图片路由已经就位。这里暂时不生成占位正文，避免把假内容混进阅读区。
          </p>
        </Panel>

        <footer className="border-t border-line pt-3 text-[11px] leading-5 text-subtle">
          内容来源：上岸啦公考学习平台「资料分析（小P）」，仅供个人学习使用。
        </footer>
      </ReaderShell>
    </div>
  );
}
