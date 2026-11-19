"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import {
  SHENLUN_WORKBENCH_STAGE_LABELS,
  SHENLUN_WORKBENCH_STAGES,
  isShenlunWorkbenchStageComplete,
  type ShenlunWorkbenchCheckIssue,
} from "@/lib/shenlun-method-workbench-learning";
import type { ShenlunWorkbenchProgress } from "@/components/shenlun/use-shenlun-workbench";
import type { ShenlunWorkbenchState } from "@/lib/shenlun-method-workbench-learning";

export function WorkbenchCard({
  children,
  className,
  "data-workbench-card": dataWorkbenchCard,
}: {
  children: ReactNode;
  className?: string;
  "data-workbench-card"?: string;
}) {
  return (
    <section
      data-workbench-card={dataWorkbenchCard}
      className={cn(
        "rounded-card border border-line bg-surface p-3 sm:p-4",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function WorkbenchInner({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border border-line bg-surface-2 px-3 py-2.5",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function WorkbenchBadge({
  children,
  tone = "line",
  className,
}: {
  children: ReactNode;
  tone?: "line" | "accent" | "mark" | "positive" | "warning" | "negative";
  className?: string;
}) {
  const toneClass =
    tone === "accent"
      ? "border-accent/40 bg-accent/5 text-accent"
      : tone === "mark"
        ? "border-mark/40 bg-mark-soft text-mark"
        : tone === "positive"
          ? "border-positive/40 bg-positive/5 text-positive"
          : tone === "warning"
            ? "border-warning/40 bg-warning/10 text-warning"
            : tone === "negative"
              ? "border-negative/40 bg-negative/5 text-negative"
              : "border-line bg-surface text-muted";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[3px] border px-1.5 py-0.5 text-2xs leading-4",
        toneClass,
        className,
      )}
    >
      {children}
    </span>
  );
}

export function WorkbenchButton({
  children,
  onClick,
  disabled = false,
  variant = "secondary",
  className,
  "data-workbench-action": dataWorkbenchAction,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  className?: string;
  "data-workbench-action"?: string;
}) {
  const variantClass =
    variant === "primary"
      ? "border-accent/50 bg-accent text-mark-ink hover:bg-accent/90 disabled:bg-accent/40"
      : variant === "danger"
        ? "border-negative/50 text-negative hover:bg-negative/10"
        : variant === "ghost"
          ? "border-transparent text-muted hover:bg-surface-2 hover:text-ink"
          : "border-line bg-surface text-ink hover:border-accent/40 hover:bg-surface-2";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-workbench-action={dataWorkbenchAction}
      className={cn(
        "inline-flex min-h-9 items-center justify-center rounded-md border px-3 text-xs transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50",
        variantClass,
        className,
      )}
    >
      {children}
    </button>
  );
}

export function WorkbenchSaveBadge({
  progress,
}: {
  progress: ShenlunWorkbenchProgress;
}) {
  if (!progress.ready) {
    return <span className="text-2xs text-subtle">读取本机进度…</span>;
  }
  const label = !progress.storageAvailable
    ? "本机存储不可用：进度只保留在当前页面"
    : progress.storageError
      ? "本机写入失败：进度只保留在当前页面"
      : progress.saveState === "saving"
        ? "保存中…"
        : progress.saveState === "saved"
          ? "已保存到本机"
          : progress.hasStoredState
            ? "已恢复本机进度"
            : "本机进度";
  return (
    <span
      data-workbench-save={progress.saveState}
      aria-live="polite"
      className={cn(
        "text-2xs",
        progress.storageError || !progress.storageAvailable
          ? "text-warning"
          : "text-subtle",
      )}
    >
      {label}
    </span>
  );
}

export function WorkbenchStageNav({
  state,
  onChange,
}: {
  state: ShenlunWorkbenchState;
  onChange: (stage: ShenlunWorkbenchState["stage"]) => void;
}) {
  return (
    <nav
      aria-label="工作台阶段"
      data-workbench-stage-nav
      className="flex flex-wrap gap-1 rounded-lg border border-line bg-surface-2 p-1"
    >
      {SHENLUN_WORKBENCH_STAGES.map((stage, index) => {
        const active = state.stage === stage;
        const done = isShenlunWorkbenchStageComplete(state, stage);
        return (
          <button
            key={stage}
            type="button"
            onClick={() => onChange(stage)}
            aria-current={active ? "step" : undefined}
            className={cn(
              "inline-flex min-h-8 flex-1 items-center justify-center gap-1 rounded-md px-2 text-2xs sm:text-xs",
              active
                ? "bg-surface text-ink shadow-[inset_0_0_0_1px_var(--color-line)]"
                : "text-muted hover:bg-surface/60 hover:text-ink",
            )}
          >
            <span className="num text-subtle">{index + 1}</span>
            {SHENLUN_WORKBENCH_STAGE_LABELS[stage]}
            {done ? (
              <span className="text-positive" aria-label="已完成">
                ✓
              </span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}

export function WorkbenchIssues({
  issues,
  emptyLabel = "没有发现明显的结构问题；仍要自己核对采分点。",
}: {
  issues: readonly ShenlunWorkbenchCheckIssue[];
  emptyLabel?: string;
}) {
  if (issues.length === 0) {
    return <p className="text-xs leading-5 text-subtle">{emptyLabel}</p>;
  }
  return (
    <ul className="space-y-1" data-workbench-issues>
      {issues.map((issue) => (
        <li
          key={issue.id}
          className={cn(
            "flex gap-1.5 text-xs leading-5",
            issue.severity === "warn" ? "text-warning" : "text-muted",
          )}
        >
          <span aria-hidden className="mt-[2px] shrink-0">
            {issue.severity === "warn" ? "!" : "·"}
          </span>
          <span>{issue.message}</span>
        </li>
      ))}
    </ul>
  );
}

export function WorkbenchSectionTitle({
  eyebrow,
  title,
  description,
  aside,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  aside?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        {eyebrow ? (
          <p className="text-2xs tracking-wide text-accent">{eyebrow}</p>
        ) : null}
        <h2 className="mt-0.5 text-sm font-semibold tracking-tight text-ink">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-xs leading-5 text-muted">{description}</p>
        ) : null}
      </div>
      {aside}
    </div>
  );
}
