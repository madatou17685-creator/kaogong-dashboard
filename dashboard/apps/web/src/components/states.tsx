import { AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface EmptyStateProps {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  compact?: boolean;
  className?: string;
}

export function EmptyState({
  title,
  description,
  action,
  icon,
  compact,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "py-5" : "py-10",
        className,
      )}
    >
      {icon ? (
        <div className="mb-4 grid size-11 place-items-center rounded-full border-2 border-line-strong bg-riso-butter text-riso-ink shadow-control">
          {icon}
        </div>
      ) : null}
      <p className="font-display text-base font-bold text-ink">{title}</p>
      {description ? (
        <div className="mt-1.5 max-w-md text-sm leading-6 text-muted">
          {description}
        </div>
      ) : null}
      {action ? (
        <div data-tap-actions className="mt-5">
          {action}
        </div>
      ) : null}
    </div>
  );
}

export interface SkeletonProps {
  className?: string;
  lines?: number;
  variant?: "block" | "text" | "circle";
}

export function Skeleton({
  className,
  lines = 1,
  variant = "block",
}: SkeletonProps) {
  const base = "skeleton-shimmer border border-line";

  if (variant === "text") {
    return (
      <div className={cn("space-y-2.5", className)} aria-hidden>
        {Array.from({ length: Math.max(1, lines) }).map((_, index) => (
          <div
            key={index}
            className={cn(
              "h-3 rounded-full",
              base,
              index === lines - 1 && lines > 1 ? "w-3/5" : "w-full",
            )}
          />
        ))}
      </div>
    );
  }

  if (variant === "circle") {
    return (
      <div
        className={cn("size-10 rounded-full", base, className)}
        aria-hidden
      />
    );
  }

  return (
    <div
      className={cn("h-24 w-full rounded-card", base, className)}
      aria-hidden
    />
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  detail?: string;
  retry?: ReactNode;
  className?: string;
  /** 标题语义层级；默认 p，错误页可传 h1 避免整页缺一级标题。 */
  titleAs?: "p" | "h1" | "h2" | "h3";
}

export function ErrorState({
  title = "数据加载失败",
  message,
  detail,
  retry,
  className,
  titleAs = "p",
}: ErrorStateProps) {
  const Title = titleAs;

  return (
    <div
      className={cn(
        "rounded-card border-2 border-line-strong bg-surface p-6 shadow-card",
        className,
      )}
      role="alert"
    >
      <div className="flex items-start gap-3.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-full border-2 border-line-strong bg-riso-coral text-riso-ink shadow-control">
          <AlertTriangle className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <Title className="font-display text-base font-bold text-ink">{title}</Title>
          <p className="mt-1 text-sm leading-6 text-muted">{message}</p>
          {detail ? (
            <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-control border-2 border-line-strong bg-surface-2 p-3 font-mono text-xs leading-5 text-muted">
              {detail}
            </pre>
          ) : null}
          {retry ? <div className="mt-4">{retry}</div> : null}
        </div>
      </div>
    </div>
  );
}
