import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import type { TodayAction } from "@/lib/today-action";

export function TodayActionPanel({ action }: { action: TodayAction }) {
  return (
    <section
      data-today-action={action.kind}
      className="rounded-card border border-accent/30 bg-accent/5 p-5"
    >
      <p className="eyebrow text-accent">{action.eyebrow}</p>
      <Link
        href={action.href}
        className="group mt-3 flex flex-col gap-4 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent sm:flex-row sm:items-end sm:justify-between"
      >
        <div className="min-w-0">
          <h2 className="font-display text-xl tracking-tight text-ink transition-colors group-hover:text-accent">
            {action.title}
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted">{action.detail}</p>
        </div>
        <span className={buttonStyles({ variant: "primary", size: "md" })}>
          {action.cta}
          <ArrowRight className="size-4" aria-hidden />
        </span>
      </Link>
    </section>
  );
}
