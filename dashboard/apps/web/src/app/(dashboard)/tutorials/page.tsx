import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { BookOpen, ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/states";
import { ExportProgressButton } from "@/components/tutorial/export-progress-button";
import { listTutorialDefinitions } from "@kg/tutorial";
import { formatFetchedAt, getTutorialIndex } from "@/lib/tutorial";

export const metadata: Metadata = {
  title: "教程 · 考公仪表盘",
};

// 本地快照在请求时读取；不做静态预渲染，避免 build 时把内容烤进 HTML。
export const instant = false;

function buildCommand(tutorialKey: string): string {
  return tutorialKey === "ziliaofenxi"
    ? "npm run tutorial:import -- --all"
    : `npm run tutorial:build -- --tutorial ${tutorialKey} --all`;
}

export default async function TutorialsPage() {
  await io();

  const definitions = listTutorialDefinitions();
  const cards = definitions.map((definition) => ({
    definition,
    index: getTutorialIndex(definition.key),
  }));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">教程</h1>
          <p className="text-xs text-muted">
            本地快照阅读器；内容只保存在本机 dashboard/content/，仅供个人学习。
          </p>
        </div>
        <ExportProgressButton
          tutorialKeys={definitions.map((definition) => definition.key)}
        />
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        {cards.map(({ definition, index }) => {
          const imported = index?.pages.length ?? 0;
          const total = index?.totalOutlinePages ?? 0;
          const counts = index?.manifest?.counts;
          const available = Boolean(index && imported > 0);

          return (
            <section
              key={definition.key}
              className="rounded-card border border-line bg-surface p-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[11px] tracking-wide text-subtle">教程</p>
                  <h2 className="mt-1 text-lg font-semibold tracking-tight text-ink">
                    {definition.title}
                  </h2>
                  {definition.subtitle ? (
                    <p className="mt-1 text-sm text-muted">
                      {definition.subtitle}
                    </p>
                  ) : null}
                </div>
                {available && index ? (
                  <Link
                    href={`${definition.basePath}/${index.defaultPageId}`}
                    prefetch={false}
                    className="inline-flex shrink-0 items-center gap-1 rounded-[6px] border border-line bg-surface-2 px-2 py-1 text-[11px] text-muted hover:text-ink"
                  >
                    继续阅读
                    <ChevronRight className="size-3" aria-hidden />
                  </Link>
                ) : null}
              </div>

              {available && index ? (
                <>
                  <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      {
                        label: "已导入页面",
                        value: `${imported} / ${total}`,
                        note:
                          imported < total
                            ? definition.key === "yanyu"
                              ? "试点"
                              : "部分导入"
                            : "全部",
                      },
                      {
                        label: "例题",
                        value: String(counts?.questions ?? "—"),
                        note: "manifest 实测",
                      },
                      {
                        label: "原稿页",
                        value: String(counts?.pdfPages ?? 0),
                        note: "pdf-page 块",
                      },
                      {
                        label: "构建时间",
                        value: formatFetchedAt(index.fetchedAt),
                        note: "Asia/Shanghai",
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-[6px] border border-line bg-surface-2 px-3 py-2"
                      >
                        <dt className="text-[11px] text-subtle">
                          {item.label}
                        </dt>
                        <dd className="mt-1 truncate text-sm font-semibold tabular-nums text-ink">
                          {item.value}
                        </dd>
                        <p className="mt-0.5 text-[10px] text-subtle">
                          {item.note}
                        </p>
                      </div>
                    ))}
                  </dl>

                  {imported < total ? (
                    <p className="mt-4 border-t border-line pt-3 text-[11px] leading-5 text-subtle">
                      当前是{definition.key === "yanyu" ? "试点" : "样板页"}导入（
                      {imported}/{total}）；全量运行{" "}
                      <code className="text-muted">
                        {buildCommand(definition.key)}
                      </code>
                      。
                    </p>
                  ) : null}
                </>
              ) : (
                <div className="mt-4 border-t border-line pt-4">
                  <EmptyState
                    icon={<BookOpen className="size-5" aria-hidden />}
                    title="还没有导入这一教程"
                    description={
                      <span>
                        运行{" "}
                        <code className="text-muted">
                          {buildCommand(definition.key)}
                        </code>{" "}
                        后再回到本页；库为空不显示假数字。
                      </span>
                    }
                  />
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
