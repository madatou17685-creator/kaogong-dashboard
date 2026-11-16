import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import type { TodayAction } from "@/lib/today-action";

export function TodayActionPanel({ action }: { action: TodayAction }) {
  return (
    <section
      data-today-action={action.kind}
      className="relative flex h-full flex-col rounded-card border border-mark/40 bg-today-surface p-5 text-today-ink"
    >
      <span
        aria-hidden
        className="absolute right-0 top-0 rounded-bl-[2px] bg-mark px-2 py-1 font-mono text-2xs tracking-[0.12em] text-mark-ink"
      >
        今日
      </span>

      <p className="eyebrow pr-12 text-today-muted">{action.eyebrow}</p>

      <Link
        href={action.href}
        className="group mt-3 flex min-h-0 flex-1 flex-col rounded-[2px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mark"
      >
        <h2 className="break-words font-display text-[1.75rem] leading-tight tracking-tight text-today-ink group-hover:underline group-hover:decoration-mark group-hover:underline-offset-4">
          {action.title}
        </h2>
        <p className="mt-2 break-words text-sm leading-6 text-today-muted">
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
          <ArrowRight className="size-4" aria-hidden />
        </span>
      </Link>
    </section>
  );
}
