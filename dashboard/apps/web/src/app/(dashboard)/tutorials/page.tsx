import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { BookOpen, ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/states";
import { ExportProgressButton } from "@/components/tutorial/export-progress-button";
import { formatFetchedAt, getTutorialIndex } from "@/lib/tutorial";

export const metadata: Metadata = {
  title: "教程 · 考公仪表盘",
};

// 本地快照在请求时读取；不做静态预渲染，避免 build 时把 3 页内容烤进 HTML。
export const instant = false;

function ImportHint() {
  return (
    <div className="space-y-2 text-left">
      <p className="text-xs text-muted">先在 dashboard/ 下运行：</p>
      <pre className="overflow-x-auto rounded-[6px] border border-line bg-surface-2 px-3 py-2 text-[11px] leading-5 text-ink">
        npm run tutorial:import -- --all
      </pre>
      <p className="text-[11px] leading-5 text-subtle">
        内容只保存在本机 dashboard/content/（已 gitignore），不上传、不公开。
      </p>
    </div>
  );
}

export default async function TutorialsPage() {
  await io();

  const index = getTutorialIndex();

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">教程</h1>
          <p className="text-xs text-muted">
            本地快照阅读器；内容来源：上岸啦公考学习平台，仅供个人学习。
          </p>
        </div>
        <ExportProgressButton />
      </header>

      {!index || index.pages.length === 0 ? (
        <section className="rounded-card border border-line bg-surface p-5">
          <EmptyState
            icon={<BookOpen className="size-6" aria-hidden />}
            title="还没有导入教程内容"
            description="数据库与代码都正常；只是本地快照不存在。抓取器会按 1 req/s 串行下载，不会并发请求站方。"
            action={<ImportHint />}
          />
        </section>
      ) : (
        <Link
          href={`/tutorials/ziliaofenxi/${index.defaultPageId}`}
          prefetch={false}
          className="group block rounded-card border border-line bg-surface p-5 transition-colors hover:border-accent/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[11px] tracking-wide text-subtle">教程</p>
              <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">
                {index.tutorial.title}
              </h2>
              {index.tutorial.subtitle ? (
                <p className="mt-1 text-sm text-muted">
                  {index.tutorial.subtitle}
                </p>
              ) : null}
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-[6px] border border-line bg-surface-2 px-2 py-1 text-[11px] text-muted group-hover:text-ink">
              继续阅读
              <ChevronRight className="size-3" aria-hidden />
            </span>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              {
                label: "已导入页面",
                value: `${index.pages.length} / ${index.totalOutlinePages}`,
                note: index.pages.length < index.totalOutlinePages ? "部分导入" : "全部",
              },
              {
                label: "例题",
                value: String(index.manifest?.counts.questions ?? "—"),
                note: "manifest 实测",
              },
              {
                label: "图片",
                value: String(index.manifest?.counts.images ?? "—"),
                note: "按 sha256 去重",
              },
              {
                label: "抓取时间",
                value: formatFetchedAt(index.fetchedAt),
                note: "Asia/Shanghai",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-[6px] border border-line bg-surface-2 px-3 py-2"
              >
                <dt className="text-[11px] text-subtle">{item.label}</dt>
                <dd className="mt-1 truncate text-sm font-semibold tabular-nums text-ink">
                  {item.value}
                </dd>
                <p className="mt-0.5 text-[10px] text-subtle">{item.note}</p>
              </div>
            ))}
          </dl>

          {index.pages.length < index.totalOutlinePages ? (
            <p className="mt-4 border-t border-line pt-3 text-[11px] leading-5 text-subtle">
              当前是样板页导入（{index.pages.length}/{index.totalOutlinePages}）；全量运行{" "}
              <code className="text-muted">
                npm run tutorial:import -- --all
              </code>
              。
            </p>
          ) : null}
        </Link>
      )}
    </div>
  );
}
