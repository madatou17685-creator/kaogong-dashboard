import { Badge } from "@/components/ui/badge";
import { KeypointRowTrigger } from "@/components/keypoint-drawer";
import type { DataTableColumn } from "@/components/data-table";
import { cn } from "@/lib/cn";
import { formatIndex, formatPercent, pathTail } from "@/lib/format";
import type { KeypointPriorityRow } from "@kg/db";

/**
 * 考点优先级表的列定义（MOD-01 从 /modules 抽出，总览与模块详情共用）。
 *
 * 主数字是报告口径的作答正确率（已答为分母）；收缩后、缺口、覆盖、
 * 优先级指数同源。行内按钮由 DataTable 的 `<tr class="relative">` 提供
 * 定位上下文，伪元素才能盖住整行。
 */
export function buildKeypointColumns(): DataTableColumn<KeypointPriorityRow>[] {
  return [
    {
      key: "keypoint",
      header: "考点",
      cell: (row) => (
        <KeypointRowTrigger keypointId={row.keypointId} name={row.name}>
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm text-ink">{row.name}</span>
            {row.lowSample ? (
              <Badge tone="neutral" className="shrink-0">
                样本不足
              </Badge>
            ) : null}
          </span>
          <span className="mt-0.5 hidden truncate text-2xs text-subtle sm:block">
            {pathTail(row.path)}
          </span>
        </KeypointRowTrigger>
      ),
    },
    {
      key: "n",
      header: "n",
      align: "right",
      sortable: true,
      cell: (row) => (
        <span
          className={cn("num", row.lowSample ? "text-subtle" : "text-ink")}
          title={row.lowSample ? "n<10：样本不足，结论仅供参考" : undefined}
        >
          {row.n}
        </span>
      ),
    },
    {
      key: "accuracy",
      header: "正确率（已答）",
      align: "right",
      sortable: true,
      cell: (row) => (
        <span className="num text-ink">
          {formatPercent(row.rawAccuracy, 1)}
        </span>
      ),
    },
    {
      key: "shrunk",
      header: "收缩后",
      align: "right",
      hideBelow: "md",
      cell: (row) => (
        <span className="num text-muted">
          {formatPercent(row.shrunkAccuracy, 1)}
        </span>
      ),
    },
    {
      key: "gap",
      header: "缺口",
      align: "right",
      sortable: true,
      cell: (row) => (
        <span
          className={cn(
            "num",
            row.gap <= 0 ? "text-positive" : "text-negative",
          )}
        >
          {row.gap <= 0 ? "达标" : `${(row.gap * 100).toFixed(1)}pt`}
        </span>
      ),
    },
    {
      key: "coverage",
      header: "覆盖",
      align: "right",
      hideBelow: "lg",
      cell: (row) => (
        <span className="num text-muted">
          {formatPercent(row.coverage, 2)}
        </span>
      ),
    },
    {
      key: "roi",
      header: (
        <span title="优先级指数：只用于排序，不是提分预测">
          优先级指数
        </span>
      ),
      align: "right",
      sortable: true,
      cell: (row) => (
        <span
          className="font-mono num text-muted"
          title="优先级指数：只用于排序，不是提分预测"
        >
          {formatIndex(row.roi)}
        </span>
      ),
    },
  ];
}
