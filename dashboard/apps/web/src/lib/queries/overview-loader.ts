import "server-only";

import { hasActiveBlueprint } from "@kg/db";
import { withReader } from "@/lib/db";
import type { LoadFailure } from "@/lib/queries/load-failure";
import {
  blueprintMissingFailure,
  toLoadFailure,
} from "@/lib/queries/load-failure";
import type { OverviewData } from "@/lib/queries/overview";
import { readOverview } from "@/lib/queries/overview";

export type OverviewResult =
  | { ok: true; data: OverviewData; loadedAt: number }
  | LoadFailure;

/**
 * 页面层唯一的读库入口：把读库失败分类成可渲染的空态，
 * 而不是让整页 500。蓝图缺失先做存在性检查、不抛异常，
 * 否则已流出的空态会被 Suspense 边界留在 hidden 状态。
 */
export function loadOverview(asOf?: string): OverviewResult {
  try {
    const data = withReader((db) => {
      if (!hasActiveBlueprint(db)) return null;
      return readOverview(db, asOf);
    });
    if (data === null) return blueprintMissingFailure();
    return { ok: true, data, loadedAt: Date.now() };
  } catch (error) {
    return toLoadFailure(error);
  }
}
