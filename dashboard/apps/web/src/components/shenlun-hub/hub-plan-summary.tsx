"use client";

import Link from "next/link";
import { CalendarCheck } from "lucide-react";
import { SHENLUN_PLAN_WEEKS } from "@kg/tutorial/shenlun-fangfa/checklists";
import { useShenlunHubPlan } from "@/components/shenlun-hub/use-shenlun-hub-storage";
import { buildHubPlanView } from "@/lib/shenlun-hub-view";

/**
 * Hub 的 4 周计划摘要（M24.5）
 *
 * 只显示总完成数与最早未完成的一周；完整 20 项回 slm-17。
 * 不在此处勾选，也不计算百分比或掌握度。
 */
export function HubPlanSummary({ basePath }: { basePath: string }) {
  const plan = useShenlunHubPlan();

  if (!plan.ready) {
    return (
      <section className="rounded-card border border-line bg-surface p-4">
        <div className="h-4 w-32 animate-pulse rounded-[4px] bg-surface-2" />
        <div className="mt-3 h-10 animate-pulse rounded-[4px] bg-surface-2" />
        <p className="mt-2 text-[11px] text-subtle">正在读取本机计划…</p>
      </section>
    );
  }

  const view = buildHubPlanView(SHENLUN_PLAN_WEEKS, plan.value);
  const current =
    view.weeks.find((week) => week.completed < week.total) ??
    view.weeks.at(-1) ??
    null;
  const allDone = view.total > 0 && view.completed >= view.total;

  return (
    <section
      data-hub-plan-summary
      className="rounded-card border border-line bg-surface p-4"
    >
      <div className="flex items-start justify-between gap-3 border-b border-line pb-2">
        <div className="flex items-center gap-2">
          <CalendarCheck className="size-4 text-subtle" aria-hidden />
          <h2 className="text-sm font-semibold text-ink">4 周计划</h2>
        </div>
        <span className="text-[11px] tabular-nums text-muted">
          总完成 {view.completed}/{view.total}
        </span>
      </div>

      {current ? (
        <div className="mt-2">
          <p className="text-[12px] font-medium text-ink">
            {allDone ? "4 周计划已完成" : `本周 · 第 ${current.week} 周`}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            {current.title} · 完成{" "}
            <span className="tabular-nums text-ink">
              {current.completed}/{current.total}
            </span>
          </p>
          <p className="mt-1 text-[10px] leading-4 text-subtle">
            {current.note}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-[11px] text-subtle">计划内容尚未导入。</p>
      )}

      <Link
        href={`${basePath}/slm-17`}
        prefetch={false}
        className="mt-2 inline-flex text-[10px] text-accent underline decoration-line underline-offset-4 hover:text-ink"
      >
        打开完整计划（20 项）
      </Link>
    </section>
  );
}
