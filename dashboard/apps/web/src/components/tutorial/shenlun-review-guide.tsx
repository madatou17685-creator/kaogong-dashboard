import Link from "next/link";
import { ArrowLeft, ClipboardList } from "lucide-react";
import type { RawShenlunReviewGuideBlock } from "@kg/tutorial";
import { tutorialPageHref } from "@kg/tutorial";

/**
 * 复盘指引块（M19.2）
 *
 * 只提供回方法、回本题自评、去错题库三个入口；错因勾选与复发记录
 * 留在方法论 slm-16，本块不重复建表单。
 */
export function ShenlunReviewGuideBlock({
  block,
}: {
  block: RawShenlunReviewGuideBlock;
}) {
  const methodPageIds = block.relatedMethodPageIds.filter(
    (pageId) => pageId !== block.errorNotebookPageId,
  );

  return (
    <section className="rounded-[8px] border border-line bg-surface p-4">
      <p className="text-[10px] tracking-wide text-subtle">复盘指引</p>
      <h2 className="mt-1 text-base font-semibold text-ink">{block.title}</h2>
      <p className="mt-2 text-[12px] leading-6 text-muted">
        本题：{block.questionTitle}。先回作答页完成逐点自评，再回方法页对照；
        错因分类与复发记录在方法论第 16 节，本页不重复记录，也不在这里打分。
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          href={tutorialPageHref("shenlun", block.practicePageId)}
          prefetch={false}
          className="inline-flex items-center gap-1 rounded-[6px] border border-accent/40 bg-surface px-2.5 py-1.5 text-[11px] font-medium text-accent hover:bg-accent/10"
        >
          <ArrowLeft className="size-3" aria-hidden />
          回本题自评
        </Link>
        {methodPageIds.map((pageId) => (
          <Link
            key={pageId}
            href={tutorialPageHref("shenlun-fangfa", pageId)}
            prefetch={false}
            className="inline-flex items-center gap-1 rounded-[6px] border border-line px-2.5 py-1.5 text-[11px] text-muted hover:bg-surface-2 hover:text-ink"
          >
            回方法：{block.relatedMethodTitles[pageId] ?? pageId}
          </Link>
        ))}
        <Link
          href={tutorialPageHref(
            "shenlun-fangfa",
            block.errorNotebookPageId,
          )}
          prefetch={false}
          className="inline-flex items-center gap-1 rounded-[6px] border border-line px-2.5 py-1.5 text-[11px] text-muted hover:bg-surface-2 hover:text-ink"
        >
          <ClipboardList className="size-3" aria-hidden />
          {block.errorChecklistCta}
        </Link>
      </div>
    </section>
  );
}
