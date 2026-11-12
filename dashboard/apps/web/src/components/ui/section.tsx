import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function SectionHeader({
  title,
  description,
  actions,
  className,
  id,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <div
      id={id}
      className={cn(
        "flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3",
        className,
      )}
    >
      <div className="min-w-0">
        <h2 className="text-base font-semibold tracking-tight text-ink">
          {title}
        </h2>
        {description ? (
          <div className="mt-1 text-xs leading-5 text-muted">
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
