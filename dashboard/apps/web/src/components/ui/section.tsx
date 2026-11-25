import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function SectionHeader({
  title,
  eyebrow,
  description,
  actions,
  className,
  id,
}: {
  title: ReactNode;
  /** 区块编号/目录词；等宽小字，放在标题上方 */
  eyebrow?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <div
      id={id}
      className={cn(
        "flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3.5",
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow ? <p className="eyebrow mb-1">{eyebrow}</p> : null}
        <h2 className="font-display text-[18px] font-medium tracking-[-0.01em] text-ink">
          {title}
        </h2>
        {description ? (
          <div className="mt-1 text-xs leading-[1.6] text-muted">
            {description}
          </div>
        ) : null}
      </div>
      {actions ? (
        <div data-tap-actions className="shrink-0">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
