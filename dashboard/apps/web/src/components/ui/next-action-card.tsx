import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/**
 * 学习首页共用的「下一步索引卡」。
 *
 * Risograph 激活标本卡：暖纸底 + 2px 深墨描边 + 珊瑚色硬偏移阴影 + 主 CTA。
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
        "group relative overflow-hidden rounded-card border-2 border-line-strong bg-today-surface p-6 shadow-[6px_6px_0_var(--riso-coral)] transition-[box-shadow,transform] duration-[160ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
        className,
      )}
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
        <div className="min-w-0">
          {index || eyebrow ? (
            <div className="flex flex-wrap items-center gap-2">
              {index ? (
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-line-strong bg-riso-butter font-mono text-xs font-bold text-riso-ink">
                  {index}
                </span>
              ) : null}
              {eyebrow ? <Badge tone="warning">{eyebrow}</Badge> : null}
            </div>
          ) : null}
          <h2
            className={cn(
              "break-words font-display text-2xl font-bold tracking-tight text-today-ink sm:text-[1.75rem]",
              index || eyebrow ? "mt-3" : "mt-0",
            )}
          >
            {title}
          </h2>
          <p className="mt-2 max-w-[72ch] text-sm leading-6 text-today-muted">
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
