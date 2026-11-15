import "server-only";

import { withReader } from "@/lib/db";
import type { TrendRange } from "@kg/db";
import type { TrendData } from "@/lib/queries/trend";
import { readTrend } from "@/lib/queries/trend";
import { toLoadFailure, type LoadFailure } from "@/lib/queries/load-failure";

export type TrendResult = { ok: true; data: TrendData } | LoadFailure;

/**
 * 趋势页读库入口。库不存在 → 可渲染的空态；查询内部抛错 →
 * query-error（不再伪装成「数据库不可用」）。
 */
export function loadTrend(
  range: TrendRange,
  fallback: boolean,
): TrendResult {
  try {
    const data = withReader((db) => readTrend(db, range));
    return { ok: true, data: { ...data, fallback } };
  } catch (error) {
    return toLoadFailure(error);
  }
}
