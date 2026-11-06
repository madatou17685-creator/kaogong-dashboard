import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { EmptyState } from "@/components/states";
import { buildHubMethodSections } from "@/lib/shenlun-hub-view";
import type { HubMethodSummaryView } from "@/lib/shenlun-hub-view";
import type { ShenlunGuidedPageFlag } from "@/lib/shenlun-guided-learning";
import type {
  TutorialLearningTutorial,
  TutorialProgress,
} from "@/lib/tutorial-learning";

const GUIDED_LABELS: Record<ShenlunGuidedPageFlag, string> = {
  planned: "带做待接入",
  available: "可带做",
  "in-progress": "带做中",
  completed: "带做✓",
  stale: "带做旧版",
};

/**
 * hub 方法论区块（M19.6 / M24.5）
 *
 * grid：17 节逐页链接，供 /shenlun/method 与 legacy hub 使用。
 * summary：Hub 总览只显示 4 章 + 阅读/自测/带做三轴 + 入口，
 *          不渲染 17 个页面链接。
 */
export function HubMethodGrid({
  tutorial,
  progress,
  guidedByPageId,
  mode = "grid",
  summary = null,
}: {
  tutorial: TutorialLearningTutorial | null;
  progress: TutorialProgress | null;
  /** 可选：/shenlun/method 传入带做状态；hub 不传时保持原行为。 */
  guidedByPageId?: Record<string, ShenlunGuidedPageFlag>;
  mode?: "grid" | "summary";
  summary?: HubMethodSummaryView | null;
}) {
  if (!tutorial?.available) {
    return (
      <section className="rounded-card border border-line bg-surface p-5">
        <EmptyState
          icon={<BookOpen className="size-5" aria-hidden />}
          title="方法论还没有导入"
          description={
            <span>
              先运行{" "}
              <code className="text-muted">
                npm run tutorial:build:shenlun-fangfa
              </code>
              ；本页不显示假进度。
            </span>
          }
        />
      </section>
    );
  }

  if (mode === "summary") {
    if (!summary) {
      return (
        <section className="rounded-card border border-line bg-surface p-5">
          <p className="text-sm font-semibold text-ink">方法论</p>
          <p className="mt-1 text-[11px] text-subtle">正在读取本机方法进度…</p>
        </section>
      );
    }

    const pageTotal = summary.read.total;
    const readDone = summary.read.done;
    const continuePage = summary.continuePage ?? summary.nextUnread;
    const allRead = pageTotal > 0 && readDone >= pageTotal;
    const methodPageId = tutorial.defaultPageId;
    const ctaHref = allRead
      ? tutorial.basePath
      : continuePage
        ? `${tutorial.basePath}/${continuePage.pageId}`
        : methodPageId
          ? `${tutorial.basePath}/${methodPageId}`
          : tutorial.basePath;
    const ctaLabel = allRead
      ? `已读 ${readDone}/${pageTotal} 节 · 复习方法`
      : readDone > 0 && continuePage
        ? `继续第 ${continuePage.pageNumber} 节 · ${continuePage.title}`
        : "从第 1 节开始";

    return (
      <section
        data-hub-method-summary
        className="rounded-card border border-line bg-surface p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
          <div>
            <p className="text-[11px] tracking-wide text-accent">方法论</p>
            <h2 className="mt-1 text-base font-semibold tracking-tight text-ink">
              {summary.chapters.length} 章 · {pageTotal} 节
            </h2>
          </div>
          <span className="text-[11px] tabular-nums text-muted">
            阅读 {readDone}/{pageTotal}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[12px] tabular-nums text-muted">
          <span data-method-axis-summary="read">
            阅读 {summary.read.done}/{summary.read.total}
          </span>
          <span data-method-axis-summary="selftest">
            自测 {summary.selfTest.answered}/{summary.selfTest.total}
          </span>
          <span data-method-axis-summary="guided">
            带做 {summary.guided.completed}/{summary.guided.total}
          </span>
        </div>

        <div className="mt-3 space-y-1.5">
          {summary.chapters.map((chapter) => (
            <div
              key={chapter.title}
              data-hub-method-chapter
              className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[5px] border border-line bg-surface-2/50 px-2.5 py-1.5"
            >
              <span className="min-w-0 flex-1 break-words text-[13px] text-ink">
                {chapter.title}
              </span>
              <span className="text-[10px] tabular-nums text-muted">
                已读 {chapter.readCount}/{chapter.total}
              </span>
              {chapter.selfTestCount > 0 ? (
                <span className="rounded-[3px] border border-line px-1 py-0.5 text-[10px] text-subtle">
                  自测 {chapter.selfTestCount}
                </span>
              ) : null}
              {chapter.guidedAvailable > 0 ? (
                <span
                  data-guided-summary="available"
                  className="rounded-[3px] border border-accent/30 px-1 py-0.5 text-[10px] text-accent"
                >
                  可带做 {chapter.guidedAvailable}
                </span>
              ) : null}
              {chapter.guidedCompleted > 0 ? (
                <span className="rounded-[3px] border border-positive/30 bg-positive/10 px-1 py-0.5 text-[10px] text-positive">
                  带做✓ {chapter.guidedCompleted}
                </span>
              ) : null}
              {chapter.guidedInProgress > 0 ? (
                <span className="rounded-[3px] border border-accent/40 bg-accent/10 px-1 py-0.5 text-[10px] text-accent">
                  带做中 {chapter.guidedInProgress}
                </span>
              ) : null}
            </div>
          ))}
        </div>

        <p className="mt-2 text-[10px] leading-5 text-subtle">
          <span data-guide-available={summary.guided.available}>
            {summary.guided.available} 节可带做
          </span>
          {" · "}
          带做完成 {summary.guided.completed}/{summary.guided.total}；带做不生成正式作答。
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-3">
          <Link
            href={ctaHref}
            prefetch={false}
            data-hub-method-cta
            className="inline-flex min-h-10 items-center gap-1 rounded-[6px] border border-accent/40 bg-accent/10 px-3 text-[12px] font-medium text-accent hover:bg-accent/15"
          >
            {ctaLabel}
            <ArrowRight className="size-3" aria-hidden />
          </Link>
          <Link
            href={tutorial.basePath}
            prefetch={false}
            className="text-[11px] text-muted underline decoration-line underline-offset-4 hover:text-ink"
          >
            全部 {pageTotal} 节
          </Link>
        </div>
      </section>
    );
  }

  const sections = buildHubMethodSections(tutorial, progress);
  const readTotal = sections.reduce(
    (sum, section) => sum + section.readCount,
    0,
  );
  const pageTotal = sections.reduce(
    (sum, section) => sum + section.pages.length,
    0,
  );
  const selfTestByPage = new Map(
    tutorial.pages.map((page) => [
      page.pageId,
      page.blocks.filter((block) => block.type === "example-reveal").length,
    ]),
  );

  return (
    <section
      data-hub-method-grid
      className="rounded-card border border-line bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
        <div>
          <p className="text-[11px] tracking-wide text-accent">方法论</p>
          <h2 className="mt-1 text-base font-semibold tracking-tight text-ink">
            {pageTotal} 节 · 逐节阅读
          </h2>
        </div>
        <span className="text-[11px] tabular-nums text-muted">
          已读 {readTotal}/{pageTotal}
        </span>
      </div>

      <div className="mt-3 space-y-4">
        {sections.map((section) => (
          <div key={section.title}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[14px] font-medium text-muted">
                {section.title}
              </h3>
              <span className="text-[11px] tabular-nums text-subtle">
                {section.readCount}/{section.pages.length}
              </span>
            </div>
            <ol className="mt-1.5 grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
              {section.pages.map((page) => (
                <li key={page.pageId}>
                  <Link
                    href={`${tutorial.basePath}/${page.pageId}`}
                    prefetch={false}
                    className="flex min-h-10 min-w-0 flex-wrap items-start gap-2 rounded-[5px] border border-line bg-surface-2 px-2 py-1.5 transition-colors hover:bg-surface"
                  >
                    <span className="mt-0.5 w-5 shrink-0 text-right text-[10px] tabular-nums text-subtle">
                      {String(page.pageNumber).padStart(2, "0")}
                    </span>
                    <span className="min-w-0 flex-1 break-words text-[12px] leading-5 text-ink">
                      {page.title}
                    </span>
                    {(selfTestByPage.get(page.pageId) ?? 0) > 0 ? (
                      <span
                        data-method-selftest-badge={selfTestByPage.get(page.pageId)}
                        className="mt-0.5 shrink-0 rounded-[3px] border border-line px-1 py-0.5 text-[10px] text-subtle"
                      >
                        自测 {selfTestByPage.get(page.pageId)}
                      </span>
                    ) : null}
                    <span
                      className={`mt-0.5 shrink-0 rounded-[3px] border px-1 py-0.5 text-[10px] ${
                        page.read
                          ? "border-positive/30 bg-positive/10 text-positive"
                          : "border-line text-subtle"
                      }`}
                    >
                      {page.read ? "已读" : "未读"}
                    </span>
                    {guidedByPageId?.[page.pageId] ? (
                      <span
                        data-guided-flag={guidedByPageId[page.pageId]}
                        className={`mt-0.5 shrink-0 rounded-[3px] border px-1 py-0.5 text-[10px] ${
                          guidedByPageId[page.pageId] === "completed"
                            ? "border-positive/30 bg-positive/10 text-positive"
                            : guidedByPageId[page.pageId] === "in-progress"
                              ? "border-accent/40 bg-accent/10 text-accent"
                              : guidedByPageId[page.pageId] === "available"
                                ? "border-accent/30 text-accent"
                                : "border-line text-subtle"
                        }`}
                      >
                        {GUIDED_LABELS[guidedByPageId[page.pageId]]}
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>

      <p className="mt-3 border-t border-line pt-2 text-[10px] leading-5 text-subtle">
        已读：阅读至页内约 85% 并短暂停留后记录；自测用于方法记忆；带做与独立实战分别记录。
      </p>
    </section>
  );
}
