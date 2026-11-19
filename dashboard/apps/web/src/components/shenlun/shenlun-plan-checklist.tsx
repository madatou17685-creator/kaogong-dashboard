"use client";

import Link from "next/link";
import type { RawShenlunPlanChecklistBlock } from "@kg/tutorial";
import type { ShenlunPlanWeekDef } from "@kg/tutorial/shenlun-fangfa/checklists";
import { buildHubPlanView } from "@/lib/shenlun-hub-view";
import { useShenlunHubPlan } from "@/components/shenlun-hub/use-shenlun-hub-storage";
import { useShenlunTargetPaper } from "@/components/shenlun/use-shenlun-target-paper";
import { resolveShenlunPlanHref } from "@/lib/shenlun-target-paper";
import {
  CopyBackupButton,
  HubSaveStatus,
  HubStorageError,
  formatShenlunHubDateTime,
} from "@/components/shenlun-hub/storage-controls";
import { ShenlunMethodPendingCard } from "@/components/shenlun/shenlun-method-pending";
import { useShenlunProvince } from "@/components/shenlun/shenlun-province-context";

/**
 * 4 周计划勾选（M19.5 / M19.6 共用）
 *
 * - 每周每项可勾选/取消；勾选写 completedAt，取消删除记录
 * - 只显示真实完成数 x/20 与每周 x/n，不显示百分比或掌握度
 * - 本教程页用 targetPageId；跨教程用 href 文字链接，不伪造 cta-panel
 */
export function ShenlunPlanChecklist({
  weeks,
  basePath,
  title = "4 周计划（可勾选）",
  compact = false,
}: {
  weeks: readonly ShenlunPlanWeekDef[];
  basePath: string;
  title?: string;
  compact?: boolean;
}) {
  const plan = useShenlunHubPlan();
  const { targetPaperId } = useShenlunTargetPaper();
  const view = buildHubPlanView(weeks, plan.value);
  const total = view.total;
  const currentWeek =
    view.weeks.find((week) => week.completed < week.total) ??
    view.weeks.at(-1) ??
    null;

  if (!plan.ready) {
    return (
      <section className="rounded-card border border-line bg-surface p-4 sm:p-5">
        <div className="h-4 w-44 animate-pulse rounded-md bg-surface-2" />
        <div className="mt-3 h-16 animate-pulse rounded-md bg-surface-2" />
        <p className="mt-2 text-xs text-subtle">正在读取本机计划…</p>
      </section>
    );
  }

  return (
    <section
      data-shenlun-plan-checklist
      className={`rounded-card border border-line bg-surface ${
        compact ? "p-3 sm:p-4" : "p-4 sm:p-5"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
        <div className="min-w-0">
          <p className="text-xs tracking-wide text-accent">训练闭环</p>
          <h2 className="mt-1 text-base font-semibold tracking-tight text-ink">
            {title}
          </h2>
          <p className="mt-1 text-xs leading-5 text-subtle">
            已完成{" "}
            <span className="font-medium num text-ink">
              {view.completed}
            </span>
            /<span className="num">{total}</span> 项。
            {currentWeek ? (
              <>
                {" "}本周{" "}
                <span className="num text-ink">
                  {currentWeek.completed}/{currentWeek.total}
                </span>
                。
              </>
            ) : null}
            勾选只存本机；取消勾选会删除完成时间。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <HubSaveStatus state={plan.saveState} savedAt={plan.savedAt} />
          <CopyBackupButton
            getText={plan.exportJson}
            onBefore={plan.flush}
            label="复制计划备份"
          />
        </div>
      </div>

      {plan.storageError ? (
        <HubStorageError
          message={plan.storageError}
          onRetry={plan.retrySave}
          onDismiss={plan.dismissError}
        />
      ) : null}

      <div className={`mt-3 grid gap-3 ${compact ? "" : "lg:grid-cols-2"}`}>
        {view.weeks.map((week) => {
          const isCurrent = currentWeek?.week === week.week;
          return (
          <section
            key={week.week}
            data-current-week={isCurrent ? "true" : undefined}
            className={`min-w-0 rounded-lg border bg-surface-2/40 p-3 ${
              isCurrent ? "border-accent/40" : "border-line"
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xs font-medium text-ink">
                第 {week.week} 周 · {week.title}
                {isCurrent ? (
                  <span className="ml-1 text-2xs text-accent">本周</span>
                ) : null}
              </h3>
              <span className="text-2xs num text-subtle">
                {week.completed}/{week.total}
              </span>
            </div>
            <p className="mt-0.5 text-2xs leading-4 text-subtle">
              {week.note}
            </p>
            <ul className="mt-1.5 space-y-1">
              {week.items.map((item) => (
                <li
                  key={item.itemId}
                  className="flex flex-wrap items-start justify-between gap-1.5 rounded-md border border-line bg-surface px-2 py-1.5"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-1.5 text-2xs leading-4 text-ink">
                    <input
                      type="checkbox"
                      checked={item.completed}
                      onChange={(event) =>
                        plan.toggle(
                          week.week,
                          item.itemId,
                          event.target.checked,
                        )
                      }
                      className="mt-0.5 size-3.5 shrink-0 accent-accent"
                    />
                    <span className="min-w-0">
                      <span>{item.label}</span>
                      {item.completed && item.completedAt !== null ? (
                        <span className="ml-1 text-2xs text-positive">
                          完成于 {formatShenlunHubDateTime(item.completedAt)}
                        </span>
                      ) : null}
                    </span>
                  </label>
                  {item.targetPageId ? (
                    <Link
                      href={`${basePath}/${item.targetPageId}`}
                      prefetch={false}
                      className="shrink-0 text-2xs text-accent underline decoration-line underline-offset-2 hover:text-ink"
                    >
                      打开方法页
                    </Link>
                  ) : item.href ? (
                    <a
                      href={resolveShenlunPlanHref(item.href, targetPaperId) ?? item.href}
                      className="shrink-0 text-2xs text-accent underline decoration-line underline-offset-2 hover:text-ink"
                    >
                      打开真题页
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
          );
        })}
      </div>

      <p className="mt-3 border-t border-line pt-2 text-2xs leading-5 text-subtle">
        计划只记录真实勾选，不计算百分比、掌握度或押题命中率；跨教程项用文字链接，不写入
        cta-panel 目标。
      </p>
    </section>
  );
}

export function ShenlunPlanChecklistBlock({
  block,
  basePath,
}: {
  block: RawShenlunPlanChecklistBlock;
  basePath: string;
}) {
  const province = useShenlunProvince();
  if (province !== "jiangsu-a") {
    return (
      <ShenlunMethodPendingCard
        testId="plan"
        title="浙江 4 周计划待补"
        description="当前 4 周计划与真题链接只覆盖江苏 A；浙江计划尚未接入，不会把江苏链接映射到浙江卷。"
      />
    );
  }
  return (
    <ShenlunPlanChecklist
      weeks={block.weeks}
      basePath={basePath}
      title={block.title}
    />
  );
}
