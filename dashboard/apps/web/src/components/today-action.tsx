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
      className="riso-card-active relative flex h-full w-full flex-col overflow-hidden p-6 text-today-ink"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          aria-hidden
          className="inline-flex w-fit items-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-riso-butter px-2.5 py-0.5 text-2xs font-bold text-riso-ink"
        >
          <span className="size-2 rounded-full border border-line-strong bg-riso-coral" />
          {action.eyebrow}
        </span>
        {isSprint ? (
          <span className="rounded-full border-[1.5px] border-line-strong bg-riso-coral px-2.5 py-0.5 font-mono text-2xs font-bold num text-riso-ink">
            冲刺 · 距考 {daysLeft} 天
          </span>
        ) : null}
      </div>

      <Link
        href={action.href}
        className="group mt-4 flex min-h-0 flex-1 flex-col rounded-control focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
      >
        <h2 className="break-words font-display text-[1.55rem] font-bold leading-snug tracking-tight text-today-ink group-hover:underline group-hover:decoration-accent group-hover:underline-offset-4">
          {action.title}
        </h2>
        <p className="mt-2.5 mb-5 break-words text-sm leading-6 text-today-muted">
          {action.detail}
        </p>
        <span
          className={buttonStyles({
            variant: "mark",
            size: "md",
            className: "mt-auto w-full justify-between",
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
          className="riso-pill tap-control group/sub mt-3 inline-flex items-center justify-between bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:bg-riso-mint hover:text-riso-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span className="truncate">
            去教程补方法：{action.tutorialLabel ?? "查看相关课时"}
          </span>
          <ArrowRight
            className="ml-2 size-3.5 shrink-0 transition-transform duration-[160ms] group-hover/sub:translate-x-0.5 motion-reduce:transition-none"
            aria-hidden
          />
        </Link>
      ) : null}

      {secondaryActions.length > 0 ? (
        <div className="mt-3 space-y-1.5 border-t border-line pt-3">
          {secondaryActions.map((extra) => (
            <Link
              key={`${extra.kind}-${extra.href}`}
              href={extra.href}
              className="tap-control group/extra flex items-center justify-between gap-2 rounded-control border border-transparent px-2.5 py-1.5 text-2xs text-today-muted transition-[background-color,border-color,color] duration-[150ms] hover:border-line-strong/40 hover:bg-surface/85 hover:text-today-ink"
            >
              <span className="truncate">
                <span className="font-semibold text-accent">{extra.eyebrow}</span>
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
