import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import type { TodayAction } from "@/lib/today-action";

export function TodayActionPanel({ action }: { action: TodayAction }) {
  return (
    <section
      data-today-action={action.kind}
      className="relative flex h-full flex-col rounded-card border border-accent/25 bg-today-surface p-6 text-today-ink"
    >
      <span
        aria-hidden
        className="inline-flex w-fit items-center gap-1.5 rounded-md border border-accent/25 bg-accent-soft px-2 py-0.5 text-2xs font-medium text-accent-strong dark:text-accent"
      >
        <span className="size-1.5 rounded-full bg-accent" />
        今日建议
      </span>

      <Link
        href={action.href}
        className="group mt-4 flex min-h-0 flex-1 flex-col rounded-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
      >
        <h2 className="break-words font-display text-[1.625rem] font-normal leading-snug tracking-tight text-today-ink group-hover:underline group-hover:decoration-accent group-hover:underline-offset-4">
          {action.title}
        </h2>
        <p className="mt-2.5 break-words text-sm leading-6 text-today-muted">
          {action.detail}
        </p>
        <span
          className={buttonStyles({
            variant: "mark",
            size: "md",
            className: "mt-auto pt-0 w-full justify-between",
          })}
        >
          {action.cta}
          <ArrowRight className="size-4" aria-hidden />
        </span>
      </Link>

      {action.kind === "keypoint" && action.tutorialHref ? (
        <Link
          href={action.tutorialHref}
          className="mt-3 inline-flex items-center justify-between rounded-control border border-line bg-surface px-3 py-2 text-xs text-ink transition-colors hover:border-line-strong hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span className="truncate">
            去教程补方法：{action.tutorialLabel ?? "查看相关课时"}
          </span>
          <ArrowRight className="ml-2 size-3.5 shrink-0 text-muted" aria-hidden />
        </Link>
      ) : null}
    </section>
  );
}
