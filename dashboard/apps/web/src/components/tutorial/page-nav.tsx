import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { cn } from "@/lib/cn";
import type { TutorialIndexPage } from "@kg/tutorial";

/**
 * 上一页 / 下一页（T9.3）
 *
 * 只在**已导入**页之间导航；首尾用不可点击占位，不制造死链。
 */
export function PageNav({
  prev,
  next,
  basePath,
  className,
  orientation = "horizontal",
}: {
  prev: TutorialIndexPage | null;
  next: TutorialIndexPage | null;
  basePath: string;
  className?: string;
  orientation?: "horizontal" | "vertical";
}) {
  return (
    <nav
      aria-label="上一页与下一页"
      className={cn(
        orientation === "horizontal"
          ? "grid gap-3 sm:grid-cols-2"
          : "space-y-3",
        className,
      )}
    >
      {prev ? (
        <Link
          href={`${basePath}/${prev.id}`}
          prefetch={false}
          className="group block rounded-card border border-line bg-surface px-3 py-2.5 transition-colors hover:bg-surface-2"
        >
          <span className="flex items-center gap-1 text-xs text-subtle">
            <ArrowLeft className="size-3" aria-hidden />
            上一页
          </span>
          <span className="mt-1 block break-words text-xs text-ink group-hover:text-ink">
            {prev.title}
          </span>
        </Link>
      ) : (
        <span className="block rounded-card border border-line bg-surface px-3 py-2.5 text-xs text-subtle">
          已是第一页
        </span>
      )}

      {next ? (
        <Link
          href={`${basePath}/${next.id}`}
          prefetch={false}
          className="group block rounded-card border border-line bg-surface px-3 py-2.5 text-right transition-colors hover:bg-surface-2"
        >
          <span className="flex items-center justify-end gap-1 text-xs text-subtle">
            下一页
            <ArrowRight className="size-3" aria-hidden />
          </span>
          <span className="mt-1 block break-words text-xs text-ink group-hover:text-ink">
            {next.title}
          </span>
        </Link>
      ) : (
        <span className="block rounded-card border border-line bg-surface px-3 py-2.5 text-right text-xs text-subtle">
          已是最后一页
        </span>
      )}
    </nav>
  );
}
