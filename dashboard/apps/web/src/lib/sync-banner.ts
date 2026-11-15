import type { SyncRunSummary } from "./sync-types.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 顶部/总览横幅的失败状态。
 *
 * `partial` 不在这里：它表示「有数据写入，但部分场次失败」，用黄色提示；
 * `locked` 是被防抖挡掉的重复请求，不算失败；`running` 交给按钮转圈表达。
 *
 * M38.3：把 collector 的载荷异常状态也计入红色，避免横幅落到「数据过期」。
 */
export const FAILED_SYNC_STATUSES = [
  "failed",
  "auth_error",
  "cursor_stuck",
  "bad_page",
  "too_many_pages",
  "empty_page",
  "duplicate_exercise",
] as const;

export type SyncBannerState =
  | { tone: "negative"; reason: "failed"; run: SyncRunSummary }
  | { tone: "warning"; reason: "partial"; run: SyncRunSummary }
  | {
      tone: "warning";
      reason: "stale";
      run: SyncRunSummary | null;
      dataAsOf: number | null;
      ageMs: number | null;
    };

export interface SyncBannerInput {
  lastRun: SyncRunSummary | null;
  dataAsOf: number | null;
  now: number;
}

function isFailed(status: string): boolean {
  return (FAILED_SYNC_STATUSES as readonly string[]).includes(status);
}

/**
 * 纯函数：决定总览页是否显示同步横幅。
 *
 * 优先级：
 *   1. 最近一次数据同步失败（failed / auth_error / cursor_stuck）→ 红
 *   2. 最近一次 partial → 黄
 *   3. dataAsOf 为 null 或距今 > 24h → 黄
 *   4. 其余不显示
 *
 * 阈值基于 dataAsOf（最后一次成功的数据写入），不是 lastRun.finished_at。
 * 红色优先于黄色：即使数据已经过期，也先告诉用户「上次同步失败了」。
 */
export function resolveSyncBanner(
  input: SyncBannerInput,
): SyncBannerState | null {
  const { lastRun, dataAsOf, now } = input;

  if (lastRun !== null && isFailed(lastRun.status)) {
    return { tone: "negative", reason: "failed", run: lastRun };
  }

  if (lastRun !== null && lastRun.status === "partial") {
    return { tone: "warning", reason: "partial", run: lastRun };
  }

  if (dataAsOf === null) {
    return {
      tone: "warning",
      reason: "stale",
      run: lastRun,
      dataAsOf: null,
      ageMs: null,
    };
  }

  const ageMs = now - dataAsOf;
  if (ageMs > DAY_MS) {
    return {
      tone: "warning",
      reason: "stale",
      run: lastRun,
      dataAsOf,
      ageMs,
    };
  }

  return null;
}
