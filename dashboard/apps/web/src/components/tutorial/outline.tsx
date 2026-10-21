import Link from "next/link";
import { cn } from "@/lib/cn";
import type { TutorialIndex } from "@kg/tutorial";

/**
 * 教程目录（T9.3 占位版）
 *
 * - 只列**实际已导入**的页；缺失页不显示，避免点进去 404
 * - 页码沿用 outline 中的原始位置，不重排
 * - 当前页 aria-current="page"
 */
export function Outline({
  index,
  currentPageId,
  className,
}: {
  index: TutorialIndex;
  currentPageId: string;
  className?: string;
}) {
  const outlinePosition = new Map(
    index.outlinePages.map((page, position) => [page.id, position + 1]),
  );

  return (
    <nav aria-label="教程目录" className={cn("space-y-2", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-xs font-semibold text-ink">目录</h2>
        <span className="text-[11px] tabular-nums text-subtle">
          {index.pages.length}/{index.totalOutlinePages} 页
        </span>
      </div>

      <ol className="space-y-0.5">
        {index.pages.map((page) => {
          const active = page.id === currentPageId;
          return (
            <li key={page.id}>
              <Link
                href={`/tutorials/ziliaofenxi/${page.id}`}
                prefetch={false}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex gap-2 rounded-[6px] px-2 py-1.5 text-xs leading-5 transition-colors",
                  active
                    ? "bg-surface-2 text-ink"
                    : "text-muted hover:bg-surface-2 hover:text-ink",
                )}
              >
                <span
                  className={cn(
                    "w-6 shrink-0 text-right tabular-nums",
                    active ? "text-accent" : "text-subtle",
                  )}
                >
                  {outlinePosition.get(page.id) ?? "—"}
                </span>
                <span className="min-w-0 break-words">{page.title}</span>
              </Link>
            </li>
          );
        })}
      </ol>

      <p className="border-t border-line pt-2 text-[11px] leading-5 text-subtle">
        只显示已导入页面；全量抓取：{" "}
        <code className="text-muted">npm run tutorial:import -- --all</code>
      </p>
    </nav>
  );
}
