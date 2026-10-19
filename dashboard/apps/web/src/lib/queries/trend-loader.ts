import "server-only";

import { withReader } from "@/lib/db";
import type { TrendRange } from "@kg/db";
import type { TrendData } from "@/lib/queries/trend";
import { readTrend } from "@/lib/queries/trend";

export type TrendResult =
  | { ok: true; data: TrendData }
  | { ok: false; detail: string };

/**
 * 趋势页读库入口。库不存在 → 可渲染的空态；查询内部抛错仍上抛
 * （那是代码缺陷，不该被兜底掩盖）。
 */
export function loadTrend(
  range: TrendRange,
  fallback: boolean,
): TrendResult {
  try {
    const data = withReader((db) => readTrend(db, range));
    return { ok: true, data: { ...data, fallback } };
  } catch (error) {
    return {
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}
