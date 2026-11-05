import Link from "next/link";
import { BookOpen } from "lucide-react";
import { EmptyState } from "@/components/states";
import { buildHubMethodSections } from "@/lib/shenlun-hub-view";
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

/** hub 方法论 17 节网格（M19.6）：只显示已读/未读，不包装成正确率。 */
export function HubMethodGrid({
  tutorial,
  progress,
  guidedByPageId,
}: {
  tutorial: TutorialLearningTutorial | null;
  progress: TutorialProgress | null;
  /** 可选：/shenlun/method 传入带做状态；hub 不传时保持原行为。 */
  guidedByPageId?: Record<string, ShenlunGuidedPageFlag>;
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

  const sections = buildHubMethodSections(tutorial, progress);
  const readTotal = sections.reduce(
    (sum, section) => sum + section.readCount,
    0,
  );
  const pageTotal = sections.reduce(
    (sum, section) => sum + section.pages.length,
    0,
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
              <h3 className="text-[11px] font-medium text-muted">
                {section.title}
              </h3>
              <span className="text-[10px] tabular-nums text-subtle">
                {section.readCount}/{section.pages.length}
              </span>
            </div>
            <ol className="mt-1.5 grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
              {section.pages.map((page) => (
                <li key={page.pageId}>
                  <Link
                    href={`${tutorial.basePath}/${page.pageId}`}
                    prefetch={false}
                    className="flex min-w-0 items-start gap-2 rounded-[5px] border border-line bg-surface-2 px-2 py-1.5 transition-colors hover:bg-surface"
                  >
                    <span className="mt-0.5 w-5 shrink-0 text-right text-[10px] tabular-nums text-subtle">
                      {String(page.pageNumber).padStart(2, "0")}
                    </span>
                    <span className="min-w-0 flex-1 break-words text-[11px] leading-5 text-ink">
                      {page.title}
                    </span>
                    <span
                      className={`mt-0.5 shrink-0 rounded-[3px] border px-1 py-0.5 text-[9px] ${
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
                        className={`mt-0.5 shrink-0 rounded-[3px] border px-1 py-0.5 text-[9px] ${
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
