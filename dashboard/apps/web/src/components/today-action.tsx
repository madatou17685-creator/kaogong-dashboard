import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import type { TodayAction } from "@/lib/today-action";

export function TodayActionPanel({
  action,
  secondaryActions = [],
  daysLeft = null,
}: {
  action: TodayAction;
  secondaryActions?: readonly TodayAction[];
  daysLeft?: number | null;
}) {
  const isSprint = daysLeft !== null && daysLeft >= 0 && daysLeft <= 14;

  return (
    <section
      data-today-action={action.kind}
      className="relative flex h-full flex-col overflow-hidden rounded-card border border-accent/25 bg-today-surface p-6 text-today-ink shadow-card"
    >
      <span
        aria-hidden
        className="absolute inset-y-6 left-0 w-[2.5px] rounded-full bg-accent"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          aria-hidden
          className="inline-flex w-fit items-center gap-1.5 rounded-control border border-accent/25 bg-accent-soft px-2 py-0.5 text-2xs font-medium text-accent-strong dark:text-accent"
        >
          <span className="size-1.5 rounded-full bg-accent" />
          {action.eyebrow}
        </span>
        {isSprint ? (
          <span className="rounded-control border border-warning/30 bg-warning-soft px-2 py-0.5 text-2xs font-medium num text-warning">
            冲刺 · 距考 {daysLeft} 天
          </span>
        ) : null}
      </div>

      <Link
        href={action.href}
        className="group mt-4 flex min-h-0 flex-1 flex-col rounded-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
      >
        <h2 className="break-words font-display text-[1.625rem] font-normal leading-snug tracking-tight text-today-ink group-hover:underline group-hover:decoration-accent group-hover:underline-offset-4">
          {action.title}
        </h2>
        <p className="mt-2.5 mb-5 break-words text-sm leading-6 text-today-muted">
          {action.detail}
        </p>
        <span
          className={buttonStyles({
            variant: "mark",
            size: "md",
            className: "mt-auto w-full justify-between pt-0",
          })}
        >
          {action.cta}
          <ArrowRight
            className="size-4 transition-transform duration-[160ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 motion-reduce:transition-none"
            aria-hidden
          />
        </span>
      </Link>

      {action.kind === "keypoint" && action.tutorialHref ? (
        <Link
          href={action.tutorialHref}
          className="group/sub mt-3 inline-flex items-center justify-between rounded-control border border-line bg-surface px-3 py-2 text-xs text-ink shadow-control transition-[border-color,background-color] duration-[160ms] hover:border-line-strong hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span className="truncate">
            去教程补方法：{action.tutorialLabel ?? "查看相关课时"}
          </span>
          <ArrowRight
            className="ml-2 size-3.5 shrink-0 text-muted transition-transform duration-[160ms] group-hover/sub:translate-x-0.5 motion-reduce:transition-none"
            aria-hidden
          />
        </Link>
      ) : null}

      {secondaryActions.length > 0 ? (
        <div className="mt-3 space-y-1.5 border-t border-line/70 pt-3">
          {secondaryActions.map((extra) => (
            <Link
              key={`${extra.kind}-${extra.href}`}
              href={extra.href}
              className="group/extra flex items-center justify-between gap-2 rounded-control px-2.5 py-1.5 text-2xs text-today-muted transition-[background-color,color] duration-[150ms] hover:bg-surface/75 hover:text-today-ink"
            >
              <span className="truncate">
                <span className="font-medium text-accent">{extra.eyebrow}</span>
                <span className="mx-1 text-subtle">·</span>
                {extra.title}
              </span>
              <ArrowRight
                className="size-3 shrink-0 transition-transform duration-[150ms] group-hover/extra:translate-x-0.5 motion-reduce:transition-none"
                aria-hidden
              />
            </Link>
          ))}
        </div>
      ) : null}
    </section>
  );
}
