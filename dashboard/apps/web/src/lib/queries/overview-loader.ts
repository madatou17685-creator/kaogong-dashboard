import "server-only";

import { withReader } from "@/lib/db";
import type { OverviewData } from "@/lib/queries/overview";
import { readOverview } from "@/lib/queries/overview";

export type OverviewResult =
  | { ok: true; data: OverviewData }
  | { ok: false; detail: string };

/**
 * 页面层唯一的读库入口：把 DbUnavailableError 变成可渲染的空态，
 * 而不是让整页 500。查询本身抛错（列缺失/蓝图缺失）仍然向上抛，
 * 因为那属于代码缺陷，不该被兜底掩盖。
 */
export function loadOverview(asOf?: string): OverviewResult {
  try {
    return {
      ok: true,
      data: withReader((db) => readOverview(db, asOf)),
    };
  } catch (error) {
    return {
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}
