import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface PanelProps {
  title?: string;
  /** 目录词/编号；等宽小字，放在标题上方 */
  eyebrow?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  headerClassName?: string;
  variant?: "panel" | "well" | "plain";
}

const VARIANT_CLASS = {
  panel: "rounded-card border-2 border-line-strong bg-surface shadow-card",
  well: "rounded-card border-2 border-line-strong bg-surface-2 shadow-card-sm",
  plain: "",
} as const;

export function Panel({
  title,
  eyebrow,
  description,
  actions,
  children,
  className,
  bodyClassName,
  headerClassName,
  variant = "panel",
}: PanelProps) {
  const hasHeader =
    title !== undefined ||
    eyebrow !== undefined ||
    description !== undefined ||
    actions !== undefined;

  return (
    <section className={cn(VARIANT_CLASS[variant], className)}>
      {hasHeader ? (
        <div
          className={cn(
            "flex flex-wrap items-start justify-between gap-3 border-b-2 border-line px-6 py-4",
            headerClassName,
          )}
        >
          <div className="min-w-0">
            {eyebrow ? <p className="eyebrow mb-1">{eyebrow}</p> : null}
            {title ? (
              <h2 className="font-display text-[19px] font-bold tracking-tight text-ink">
                {title}
              </h2>
            ) : null}
            {description ? (
              <div className="mt-1 text-xs leading-[1.6] text-muted">
                {description}
              </div>
            ) : null}
          </div>
          {actions ? <div className="shrink-0">{actions}</div> : null}
        </div>
      ) : null}
      <div className={bodyClassName ?? "p-6"}>{children}</div>
    </section>
  );
}
