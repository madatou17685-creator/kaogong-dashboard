import type { SyncIncrementalResult } from "./syncIncremental.ts";

/**
 * 只有确实写入新会话/作答或刷新了 report/detail 时才需要重算 daily_rollup；
 * 增量轮询空跑（0 插入 / 0 更新 / 0 报告 / 0 明细）和 locked 跳过均不得写库，
 * 避免每 5 分钟无效撑大 WAL 并击穿 Web 只读查询缓存。
 */
export function hasIncrementalWrites(result: SyncIncrementalResult): boolean {
  if (result.status === "locked") return false;
  return (
    result.history.inserted > 0 ||
    result.history.updated > 0 ||
    result.report.ok > 0 ||
    result.detail.ok > 0
  );
}
