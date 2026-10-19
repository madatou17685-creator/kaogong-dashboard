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
        compact ? "py-4" : "py-8",
        className,
      )}
    >
      {icon ? <div className="mb-3 text-subtle">{icon}</div> : null}
      <p className="text-sm font-medium text-ink">{title}</p>
      {description ? (
        <div className="mt-1 max-w-sm text-sm leading-6 text-muted">
          {description}
        </div>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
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
  const base = "animate-pulse motion-reduce:animate-none bg-surface-2";

  if (variant === "text") {
    return (
      <div className={cn("space-y-2", className)} aria-hidden>
        {Array.from({ length: Math.max(1, lines) }).map((_, index) => (
          <div
            key={index}
            className={cn(
              "h-3 rounded-[3px]",
              base,
              index === lines - 1 && lines > 1 ? "w-2/3" : "w-full",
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
      className={cn("h-24 w-full rounded-[6px]", base, className)}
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
}

export function ErrorState({
  title = "数据加载失败",
  message,
  detail,
  retry,
  className,
}: ErrorStateProps) {
  return (
    <div
      className={cn(
        "rounded-card border border-line bg-surface p-4",
        className,
      )}
      role="alert"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle
          className="mt-0.5 size-4 shrink-0 text-negative"
          aria-hidden
        />
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">{title}</p>
          <p className="mt-1 text-sm leading-6 text-muted">{message}</p>
          {detail ? (
            <p className="mt-2 break-words font-mono text-xs leading-5 text-subtle">
              {detail}
            </p>
          ) : null}
          {retry ? <div className="mt-3">{retry}</div> : null}
        </div>
      </div>
    </div>
  );
}
