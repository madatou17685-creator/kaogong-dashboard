import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/**
 * 学习首页共用的「下一步索引卡」。
 *
 * 只负责表现：浅色纸卡 + 左侧黄铜规则 + 一个主 CTA。
 * 教程的续学与申论的下一步共用它，但标题、状态、数据和副操作由各自页面提供。
 */
export function NextActionCard({
  index,
  eyebrow,
  title,
  detail,
  meta,
  href,
  cta,
  secondary,
  className,
}: {
  /** 目录编号/阅读顺序；只作为静态标签，不渲染成可点击控件。 */
  index?: string;
  eyebrow?: ReactNode;
  title: ReactNode;
  detail: ReactNode;
  meta?: ReactNode;
  href?: string | null;
  cta: string;
  secondary?: ReactNode;
  className?: string;
}) {
  return (
    <section
      data-learning-next-action
      className={cn(
        "group relative overflow-hidden rounded-card border border-line bg-surface p-6 shadow-card transition-[border-color,box-shadow] duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-line-strong hover:shadow-card-hover",
        className,
      )}
    >
      <span
        aria-hidden
        className="absolute inset-y-6 left-0 w-[2px] rounded-full bg-accent"
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div className="min-w-0">
          {index || eyebrow ? (
            <div className="flex flex-wrap items-center gap-2">
              {index ? <span className="catalog-no text-accent">{index}</span> : null}
              {index ? (
                <span aria-hidden className="h-px w-5 bg-accent/50" />
              ) : null}
              {eyebrow ? <Badge tone="neutral">{eyebrow}</Badge> : null}
            </div>
          ) : null}
          <h2
            className={cn(
              "break-words font-display text-2xl font-normal tracking-tight text-ink sm:text-[1.75rem]",
              index || eyebrow ? "mt-3" : "mt-0",
            )}
          >
            {title}
          </h2>
          <p className="mt-2 max-w-[72ch] text-sm leading-6 text-muted">
            {detail}
          </p>
          {meta ? (
            <div className="catalog-no mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
              {meta}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          {href ? (
            <ButtonLink
              href={href}
              prefetch={false}
              variant="mark"
              size="md"
              className="group/cta"
            >
              {cta}
              <ArrowRight
                className="size-4 transition-transform duration-[160ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/cta:translate-x-0.5 motion-reduce:transition-none"
                aria-hidden
              />
            </ButtonLink>
          ) : null}
          {secondary}
        </div>
      </div>
    </section>
  );
}
