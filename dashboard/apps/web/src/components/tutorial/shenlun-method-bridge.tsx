import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import type { RawShenlunMethodBridgeBlock } from "@kg/tutorial";
import { tutorialPageHref } from "@kg/tutorial";

/**
 * 方法导入块（M19.2）
 *
 * 只渲染题型 → 方法论页的入口与来源说明；真正的只读内容块由构建器
 * 从 course.ts 投影到同一页，紧跟在下方，避免手写第二份内容源。
 */
export function ShenlunMethodBridgeBlock({
  block,
}: {
  block: RawShenlunMethodBridgeBlock;
}) {
  return (
    <section className="rounded-[8px] border border-accent/30 bg-accent/5 p-4">
      <p className="text-[10px] tracking-wide text-accent">方法导入</p>
      <h2 className="mt-1 text-base font-semibold text-ink">{block.title}</h2>
      <p className="mt-2 text-[12px] leading-6 text-muted">
        本题是「{block.questionType}」，对应方法论《{block.methodPageTitle}》。
        下面 {block.sourceBlockIds.length} 段是从方法页只读引用的原文，不是本题答案，
        也不替代你的独立书写。
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          href={tutorialPageHref("shenlun-fangfa", block.methodPageId)}
          prefetch={false}
          className="inline-flex items-center gap-1 rounded-[6px] border border-line px-2.5 py-1.5 text-[11px] text-muted hover:bg-surface-2 hover:text-ink"
        >
          <BookOpen className="size-3" aria-hidden />
          打开方法论
        </Link>
        <Link
          href={tutorialPageHref("shenlun", block.practicePageId)}
          prefetch={false}
          className="inline-flex items-center gap-1 rounded-[6px] border border-accent/40 bg-surface px-2.5 py-1.5 text-[11px] font-medium text-accent hover:bg-accent/10"
        >
          {block.ctaLabel}
          <ArrowRight className="size-3" aria-hidden />
        </Link>
      </div>
    </section>
  );
}
