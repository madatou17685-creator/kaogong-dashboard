import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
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
 *
 * MOD-01：有 href 时整张卡是一个 <Link>；「去学」是同一容器内的绝对定位
 * 兄弟链接，不嵌套 <a>，也不再用伪元素覆盖层（覆盖层会让点击命中测试
 * 和自动化点击不稳定）。
 */
export function ModuleCard({
  data,
  href,
  tutorialHref,
  subTutorialLinks,
}: {
  data: ModuleCardData;
  /** 模块详情页链接；缺省时卡片不可点（详情页自身、报告缺模块） */
  href?: string;
  tutorialHref?: string;
  /** 广东/江苏等考情下的子科快捷入口（非嵌套兄弟链接） */
  subTutorialLinks?: ReadonlyArray<{ href: string; label: string }>;
}) {
  if (!data.present) {
    return (
      <div className="riso-card flex h-full flex-col p-5 opacity-75">
        <div className="flex items-start justify-between gap-3">
          <p className="font-display text-base font-bold text-ink">{data.module}</p>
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

  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1 font-display text-base font-bold text-ink">
            <span className="truncate">{data.module}</span>
            {href ? (
              <ChevronRight
                className="size-4 shrink-0 text-subtle transition-colors group-hover:text-accent"
                aria-hidden
              />
            ) : null}
          </p>
          <p className="mt-1 font-mono text-2xs num text-subtle">
            n={data.n} · 题库 {formatInt(data.q)}
          </p>
        </div>
        {tutorialHref ? (
          // 给绝对定位的「去学」留出与旧按钮相同的空间
          <span className="h-7 w-14 shrink-0" aria-hidden />
        ) : (
          <span
            className="shrink-0 rounded-full border border-line-sheet bg-surface-2 px-2.5 py-0.5 font-mono text-2xs font-medium num text-muted"
            title="优先级指数（只用于弱项排序，不是提分预测）"
          >
            优先级 {data.roi.toFixed(2)}
          </span>
        )}
      </div>

      <div className="mt-5 flex items-baseline justify-between gap-3">
        <div>
          <p className="font-display text-[2.25rem] font-bold leading-none tracking-tight num text-ink">
            {formatPercent(data.accuracy, 1)}
          </p>
          <p className="mt-1.5 text-2xs text-subtle">正确率 · 已答为分母</p>
        </div>
        <Badge
          tone={gapPt <= 0 ? "positive" : "negative"}
          title="按经验贝叶斯收缩正确率相对激活考情蓝图目标测算的缺口，用于弱项排序"
        >
          {gapPt <= 0 ? "达标" : `收缩缺口 ${gapPt.toFixed(1)}pt`}
        </Badge>
      </div>

      <div className="mt-5">
        <div className="relative h-3.5 w-full overflow-hidden rounded-full border-2 border-line-strong bg-surface riso-halftone">
          <div
            className={cn(
              "h-full",
              accuracyPct > 0 && accuracyPct < 100 && "border-r-2 border-line-strong",
              gapPt <= 0 ? "bg-riso-mint" : "bg-riso-coral",
            )}
            style={{ width: `${accuracyPct}%` }}
          />
          <span
            className="absolute inset-y-0 w-[2px] bg-line-strong"
            style={{ left: `${targetPct}%` }}
            title={`目标 ${formatPercent(data.target, 0)}`}
            aria-hidden
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-2xs text-subtle">
          <span>正确率 vs 目标</span>
          <span className="font-mono num">
            {data.coverage === null
              ? "覆盖 —"
              : `覆盖 ${formatPercent(data.coverage, 2)}`}
          </span>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4 text-xs">
        <div>
          <dt className="text-subtle">目标</dt>
          <dd className="mt-0.5 font-semibold num text-ink">
            {formatPercent(data.target, 0)}
          </dd>
        </div>
        <div title="按经验贝叶斯收缩正确率相对激活考情蓝图目标测算的缺口（与直接差值略有差异属正常）">
          <dt className="text-subtle">收缩缺口</dt>
          <dd
            className={cn(
              "mt-0.5 font-semibold num",
              gapPt <= 0 ? "text-positive" : "text-negative",
            )}
          >
            {gapPt <= 0 ? "0pt" : `${gapPt.toFixed(1)}pt`}
          </dd>
        </div>
        <div>
          <dt className="text-subtle">秒/题</dt>
          <dd className="mt-0.5 font-semibold num text-ink">
            {data.secondsPerPaperQuestion === null
              ? "—"
              : `${data.secondsPerPaperQuestion.toFixed(1)}s`}
          </dd>
        </div>
      </dl>

      <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-3">
        <p className="text-2xs leading-4 text-subtle">
          单场练习卷面得分率（未答计 0，最近 60 套）{" "}
          <span className="font-semibold num text-muted">
            {formatPercent(data.paperScoreRate, 1)}
          </span>
          {data.speedPaperQuestions > 0 ? (
            <span className="num">
              {" "}
              · n={data.speedPaperQuestions} 卷面题
            </span>
          ) : null}
        </p>
        {href ? (
          <span className="shrink-0 text-2xs font-semibold text-accent">
            考点 {data.keypointCount} →
          </span>
        ) : null}
      </div>
      {subTutorialLinks && subTutorialLinks.length > 0 ? (
        <div className="mt-3 h-7 shrink-0" aria-hidden />
      ) : null}
    </>
  );

  const shellClass =
    "riso-card flex h-full flex-col p-6 transition-[box-shadow,transform] duration-[150ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:transform-none motion-reduce:hover:translate-x-0 motion-reduce:hover:translate-y-0";

  return (
    <div className="group relative h-full">
      {href ? (
        <Link
          href={href}
          prefetch={false}
          aria-label={`查看${data.module}的考点明细`}
          className={cn(
            shellClass,
            "hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-card-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          )}
        >
          {content}
        </Link>
      ) : (
        <div className={shellClass}>{content}</div>
      )}

      {tutorialHref ? (
        <Link
          href={tutorialHref}
          prefetch={false}
          className="riso-tool tap-expand group/tut absolute right-5 top-5 z-10 inline-flex h-7 items-center gap-1 bg-surface px-2.5 text-2xs font-semibold text-ink hover:bg-riso-butter hover:text-riso-ink"
        >
          去学
          <ArrowRight className="size-3 transition-transform duration-[160ms] group-hover/tut:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
        </Link>
      ) : null}

      {subTutorialLinks && subTutorialLinks.length > 0 ? (
        <div
          className="absolute inset-x-6 bottom-4 z-10 flex flex-wrap items-center gap-1.5 border-t border-line pt-2"
          aria-label={`${data.module}子科快捷入口`}
        >
          <span className="text-2xs text-subtle">子科</span>
          {subTutorialLinks.map((sub) => (
            <Link
              key={sub.href}
              href={sub.href}
              prefetch={false}
              data-inline-trigger="true"
              className="inline-flex items-center gap-0.5 rounded-full border border-line-sheet bg-surface-2 px-2 py-0.5 text-2xs font-medium text-ink transition-colors hover:bg-riso-butter hover:text-riso-ink"
            >
              {sub.label}
              <ArrowRight className="size-2.5" aria-hidden />
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
