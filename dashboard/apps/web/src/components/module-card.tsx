import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { formatInt, formatPercent } from "@/lib/format";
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
      <div className="flex h-full flex-col rounded-card border border-line bg-surface p-5 opacity-60">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-medium text-ink">{data.module}</p>
          <Badge tone="neutral">无报告数据</Badge>
        </div>
        <p className="mt-3 text-sm text-muted">报告树无此模块</p>
        {data.paperScoreRate !== null ? (
          <p className="mt-auto pt-4 text-2xs leading-4 text-subtle">
            单场练习卷面得分率（未答计 0，最近 60 套）{" "}
            <span className="num">
              {formatPercent(data.paperScoreRate, 1)}
            </span>
          </p>
        ) : null}
      </div>
    );
  }

  const gapPt = data.gap * 100;
  const accuracyPct =
    data.accuracy === null
      ? 0
      : Math.max(0, Math.min(100, data.accuracy * 100));
  const targetPct = Math.max(0, Math.min(100, data.target * 100));

  return (
    <div className="group flex h-full flex-col rounded-card border border-line bg-surface p-5 transition-colors duration-150 hover:border-line-strong">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink">{data.module}</p>
          <p className="mt-1 text-2xs num text-subtle">
            n={data.n} · 题库 {formatInt(data.q)}
          </p>
        </div>
        {tutorialHref ? (
          <Link
            href={tutorialHref}
            prefetch={false}
            className="tap-control inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-line bg-surface px-2 text-2xs text-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            去学
            <ArrowRight className="size-3" aria-hidden />
          </Link>
        ) : (
          <span
            className="shrink-0 rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-2xs num text-subtle"
            title="优先级指数：只用于排序，不是提分预测"
          >
            {data.roi.toFixed(4)}
          </span>
        )}
      </div>

      <div className="mt-5 flex items-baseline justify-between gap-3">
        <div>
          <p className="text-[2.5rem] font-semibold leading-none tracking-tight num text-ink">
            {formatPercent(data.accuracy, 1)}
          </p>
          <p className="mt-1.5 text-2xs text-subtle">正确率 · 已答为分母</p>
        </div>
        <Badge tone={gapPt <= 0 ? "positive" : "negative"}>
          {gapPt <= 0 ? "达标" : `缺口 ${gapPt.toFixed(1)}pt`}
        </Badge>
      </div>

      <div className="mt-5">
        <div className="relative h-1.5 rounded-full bg-surface-3">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-accent"
            style={{ width: `${accuracyPct}%` }}
          />
          <span
            className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-ink/50"
            style={{ left: `${targetPct}%` }}
            title={`目标 ${formatPercent(data.target, 0)}`}
            aria-hidden
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-2xs text-subtle">
          <span>正确率 vs 目标</span>
          <span className="num">
            {data.coverage === null
              ? "覆盖 —"
              : `覆盖 ${formatPercent(data.coverage, 2)}`}
          </span>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4 text-xs">
        <div>
          <dt className="text-subtle">目标</dt>
          <dd className="mt-0.5 num text-ink">
            {formatPercent(data.target, 0)}
          </dd>
        </div>
        <div>
          <dt className="text-subtle">缺口</dt>
          <dd
            className={cn(
              "mt-0.5 num",
              gapPt <= 0 ? "text-positive" : "text-negative",
            )}
          >
            {gapPt <= 0 ? "0pt" : `${gapPt.toFixed(1)}pt`}
          </dd>
        </div>
        <div>
          <dt className="text-subtle">秒/题</dt>
          <dd className="mt-0.5 num text-ink">
            {data.secondsPerPaperQuestion === null
              ? "—"
              : `${data.secondsPerPaperQuestion.toFixed(1)}s`}
          </dd>
        </div>
      </dl>

      <p className="mt-auto pt-3 text-2xs leading-4 text-subtle">
        单场练习卷面得分率（未答计 0，最近 60 套）{" "}
        <span className="num text-muted">
          {formatPercent(data.paperScoreRate, 1)}
        </span>
        {data.speedPaperQuestions > 0 ? (
          <span className="num"> · n={data.speedPaperQuestions} 卷面题</span>
        ) : null}
      </p>
    </div>
  );
}
