import Link from "next/link";
import type { RawShenlunWorkbenchBlock } from "@kg/tutorial";

/**
 * 方法工作台入口（M63）
 *
 * 教程里只放 questionKey；链接到 /shenlun/workbench/<paperId>/<questionId>。
 */
export function ShenlunWorkbenchEntryBlock({
  block,
}: {
  block: RawShenlunWorkbenchBlock;
}) {
  const [paperId, questionId] = block.questionKey.split("/");
  const href =
    paperId && questionId
      ? `/shenlun/workbench/${paperId}/${questionId}`
      : null;
  return (
    <section
      data-shenlun-workbench-entry={block.questionKey}
      className="rounded-card border border-accent/35 bg-accent/5 p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-2xs tracking-wide text-accent">小题方法工作台</p>
          <h2 className="mt-0.5 text-sm font-semibold tracking-tight text-ink">
            {block.title ?? "用方法做这道题"}
          </h2>
          <p className="mt-1 max-w-[62ch] text-xs leading-5 text-muted">
            {block.description ??
              "半独立练习：审题 → 找点 → 归并 → 成句 → 复盘。先自己做，再看对照；不计分，不生成正式作答。"}
          </p>
          <p className="mt-1 text-2xs leading-4 text-subtle">
            题目投影自题库 {block.questionKey}；模型只存教学脚本，不改题库与
            questionHash。
          </p>
        </div>
        {href ? (
          <Link
            href={href}
            prefetch={false}
            className="tap-control inline-flex min-h-10 shrink-0 items-center rounded-md border border-accent/50 bg-accent px-3 text-xs text-mark-ink hover:bg-accent/90"
          >
            进入工作台 →
          </Link>
        ) : (
          <span className="text-2xs text-warning">
            questionKey 配置非法：{block.questionKey}
          </span>
        )}
      </div>
    </section>
  );
}
