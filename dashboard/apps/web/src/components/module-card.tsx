import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/format";
import type { ModuleCardData } from "@/lib/queries/modules";

/**
 * 模块卡（T4.3）
 *
 * 主数字是**报告口径的作答正确率**（correct / answer_count），
 * 与目标、缺口、ROI、折算分同源（D26）。
 *
 * 副行才是单场口径（最近 60 套的卷面得分率 correct / question_count），
 * 永远不能换算成缺口/分数。
 */
export function ModuleCard({
  data,
  tutorialHref,
}: {
  data: ModuleCardData;
  tutorialHref?: string;
}) {
  if (!data.present) {
    return (
      <div className="rounded-card border border-line bg-surface p-4 opacity-60">
        <p className="text-sm font-medium text-ink">{data.module}</p>
        <p className="mt-2 text-sm text-muted">报告树无此模块</p>
        {data.paperScoreRate !== null ? (
          <p className="mt-3 text-[11px] leading-4 text-subtle">
            单场练习卷面得分率（未答计 0，最近 60 套）{" "}
            <span className="tabular-nums">
              {formatPercent(data.paperScoreRate, 1)}
            </span>
          </p>
        ) : null}
      </div>
    );
  }

  const gapPt = data.gap * 100;

  return (
    <div className="flex h-full flex-col rounded-card border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink">{data.module}</p>
          <p className="mt-0.5 text-[11px] tabular-nums text-subtle">
            n={data.n} / 题库 {data.q}
          </p>
        </div>
        <span
          className="shrink-0 rounded-[4px] bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-muted"
          title="优先级指数：只用于排序，不是提分预测"
        >
          {data.roi.toFixed(4)}
        </span>
      </div>

      {tutorialHref ? (
        <Link
          href={tutorialHref}
          prefetch={false}
          className="mt-2 inline-flex items-center gap-1 self-start rounded-[4px] border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-[11px] text-accent hover:bg-accent/15"
        >
          去学
          <ArrowRight className="size-3" aria-hidden />
        </Link>
      ) : null}

      <div className="mt-3">
        <p className="flex items-baseline gap-1 text-2xl font-semibold tabular-nums text-ink">
          {formatPercent(data.accuracy, 1)}
        </p>
        <p className="text-[11px] text-subtle">正确率（已答为分母）</p>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
        <div>
          <dt className="text-subtle">目标</dt>
          <dd className="tabular-nums text-ink">
            {formatPercent(data.target, 0)}
          </dd>
        </div>
        <div>
          <dt className="text-subtle">缺口</dt>
          <dd
            className={cn(
              "tabular-nums",
              gapPt <= 0 ? "text-positive" : "text-negative",
            )}
          >
            {gapPt <= 0 ? "达标" : `${gapPt.toFixed(1)}pt`}
          </dd>
        </div>
        <div>
          <dt className="text-subtle">覆盖率</dt>
          <dd className="tabular-nums text-ink">
            {formatPercent(data.coverage, 2)}
          </dd>
        </div>
        <div>
          <dt className="text-subtle">秒/卷面题</dt>
          <dd className="tabular-nums text-ink">
            {data.secondsPerPaperQuestion === null
              ? "—"
              : `${data.secondsPerPaperQuestion.toFixed(1)}s`}
          </dd>
        </div>
      </dl>

      <p className="mt-auto pt-3 text-[11px] leading-4 text-subtle">
        单场练习卷面得分率（未答计 0，最近 60 套）{" "}
        <span className="tabular-nums text-muted">
          {formatPercent(data.paperScoreRate, 1)}
        </span>
        {data.speedPaperQuestions > 0 ? (
          <span className="tabular-nums"> · n={data.speedPaperQuestions} 卷面题</span>
        ) : null}
      </p>
    </div>
  );
}
