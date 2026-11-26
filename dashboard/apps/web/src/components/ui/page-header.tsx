import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function PageHeader({
  eyebrow,
  title,
  description,
  catalog,
  meta,
  actions,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** 卷/期、快照编号或截止时间；等宽元数据，不抢标题 */
  catalog?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("border-b-2 border-line-strong pb-5", className)}>
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0 max-w-[72ch]">
          {eyebrow ? (
            <nav
              aria-label="当前位置"
              className="font-mono text-2xs font-medium leading-4 text-subtle"
            >
              {eyebrow}
            </nav>
          ) : null}
          <h1 className="mt-1.5 font-display text-display font-bold leading-[1.08] tracking-[-0.025em] text-ink">
            {title}
          </h1>
          {description ? (
            <p className="mt-2 text-sm leading-[1.65] text-muted">{description}</p>
          ) : null}
          {catalog ? (
            <div className="catalog-no mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
              {catalog}
            </div>
          ) : null}
          {meta ? (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-subtle">
              {meta}
            </div>
          ) : null}
        </div>
        {actions ? (
          <div data-tap-actions className="flex flex-wrap items-center gap-2">
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}
