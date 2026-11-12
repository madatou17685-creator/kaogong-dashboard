const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export type FreshnessLevel = "fresh" | "warning" | "stale" | "unknown";

export interface Freshness {
  level: FreshnessLevel;
  /** 状态点背景色 */
  dotClass: string;
  /** 异常状态文字色；正常为 null */
  toneClass: string | null;
  /** 390 顶栏可见的短文案；正常为 null */
  statusText: string | null;
  /** title / aria-label 用的完整说明 */
  statusLong: string;
}

/**
 * 数据新鲜度（D27）。
 *
 * 阈值与既有顶栏一致：
 *   < 6h      正常
 *   6–24h     超过 6 小时未同步
 *   > 24h     过期 N 天（N 向下取整，最小 1）
 *   null      从未成功同步
 */
export function resolveFreshness(
  dataAsOf: number | null,
  now: number,
): Freshness {
  if (dataAsOf === null) {
    return {
      level: "unknown",
      dotClass: "bg-warning",
      toneClass: "text-warning",
      statusText: "从未成功同步",
      statusLong: "从未成功同步",
    };
  }

  const age = Math.max(0, now - dataAsOf);
  if (age < 6 * HOUR_MS) {
    return {
      level: "fresh",
      dotClass: "bg-positive",
      toneClass: null,
      statusText: null,
      statusLong: "正常",
    };
  }

  if (age <= DAY_MS) {
    return {
      level: "warning",
      dotClass: "bg-warning",
      toneClass: "text-warning",
      statusText: "超过 6 小时未同步",
      statusLong: "超过 6 小时未同步",
    };
  }

  const days = Math.max(1, Math.floor(age / DAY_MS));
  return {
    level: "stale",
    dotClass: "bg-negative",
    toneClass: "text-negative",
    statusText: `过期 ${days} 天`,
    statusLong: `超过 24 小时未同步，已过期 ${days} 天`,
  };
}
