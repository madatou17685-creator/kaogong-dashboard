import type { ShenlunHubSummary } from "@/lib/shenlun-hub-next-action";

/**
 * 申论学习中心统计区（M19.1）
 *
 * 只消费 buildShenlunHubSummary；不重算 buildShenlunStats，也不出现正确率。
 * 保留 data-home-shenlun 属性，供既有 e2e:shenlun 首页断言复用。
 */
export function HubStats({ summary }: { summary: ShenlunHubSummary }) {
  const coverage =
    summary.shenlunStats && summary.shenlunStats.selfCoverage !== null
      ? `${summary.coveredPointCount}/${summary.reviewedPointCount}`
      : "—";

  return (
    <>
      <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
          <dt className="text-[11px] text-subtle">方法阅读</dt>
          <dd className="mt-1 text-sm font-semibold tabular-nums text-ink">
            {summary.methodAvailable
              ? `${summary.methodReadPages}/${summary.methodTotalPages}`
              : "—"}
          </dd>
          <p className="mt-0.5 text-[10px] text-subtle">本机阅读记录</p>
        </div>
        <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
          <dt className="text-[11px] text-subtle">真题作答</dt>
          <dd
            className="mt-1 text-sm font-semibold tabular-nums text-ink"
            data-home-shenlun="answered"
          >
            {summary.shenlunAvailable
              ? `${summary.answeredQuestions}/${summary.totalQuestions}`
              : "—"}
          </dd>
          <p className="mt-0.5 text-[10px] text-subtle">至少提交一次</p>
        </div>
        <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
          <dt className="text-[11px] text-subtle">完成复盘</dt>
          <dd
            className="mt-1 text-sm font-semibold tabular-nums text-ink"
            data-home-shenlun="reviewed"
          >
            {summary.shenlunAvailable
              ? `${summary.reviewedQuestions}/${summary.totalQuestions}`
              : "—"}
          </dd>
          <p className="mt-0.5 text-[10px] text-subtle">最新一次全部评点</p>
        </div>
        <div className="rounded-[6px] border border-line bg-surface-2 px-3 py-2">
          <dt className="text-[11px] text-subtle">待改进</dt>
          <dd
            className="mt-1 text-sm font-semibold tabular-nums text-ink"
            data-home-shenlun="pending"
          >
            {summary.shenlunAvailable ? summary.pendingReviewPoints : "—"}
          </dd>
          <p className="mt-0.5 text-[10px] text-subtle">
            最新稿 partial / missed / 待改进
          </p>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-3 text-[11px] text-muted">
        <span>
          待自评{" "}
          <span
            className="font-medium tabular-nums text-ink"
            data-home-shenlun="unreviewed"
          >
            {summary.shenlunAvailable ? summary.unreviewedPointCount : "—"}
          </span>
          <span className="ml-1 text-subtle">
            项 · 未评完不会算完成复盘
          </span>
        </span>
        <span>
          人工判断覆盖{" "}
          <span
            className="font-medium tabular-nums text-ink"
            data-home-shenlun="coverage"
          >
            {coverage}
          </span>
          <span className="ml-1 text-subtle">
            · 不是正确率或得分 · 内容点 {summary.rubricPointCount} 个 ·
            篇章维度 {summary.criterionCount} 个
          </span>
        </span>
      </div>

      {summary.orphanCount > 0 ? (
        <p
          data-home-shenlun="orphans"
          className="mt-2 rounded-[4px] border border-accent/30 bg-accent/5 px-2 py-1.5 text-[10px] leading-4 text-muted"
        >
          本机另有 {summary.orphanCount} 组旧作答不属于当前卷（内容更新后保留，不删除、不计入上方统计）。
          打开全卷复盘可查看。
        </p>
      ) : null}
    </>
  );
}
