import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { ShenlunHubNextAction } from "@/lib/shenlun-hub-next-action";

/** 下一步动作卡；空态不渲染按钮，由外层显示真实空态 */
export function HubNextAction({ action }: { action: ShenlunHubNextAction }) {
  if (action.kind === "empty" || action.href === null) return null;

  return (
    <div
      data-home-shenlun="next-action"
      data-next-action-kind={action.kind}
      data-next-action-href={action.href}
      className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-accent/30 bg-accent/5 px-3 py-2.5"
    >
      <div>
        <p className="text-[10px] tracking-wide text-accent">下一步</p>
        <p className="mt-0.5 text-[12px] font-medium text-ink">
          {action.detail}
        </p>
      </div>
      <Link
        href={action.href}
        prefetch={false}
        className="inline-flex items-center gap-1 rounded-[4px] border border-accent/40 bg-surface px-2 py-1 text-[10px] text-accent hover:bg-accent/10"
      >
        {action.label}
        <ChevronRight className="size-3" aria-hidden />
      </Link>
    </div>
  );
}
