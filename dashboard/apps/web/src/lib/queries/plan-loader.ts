import "server-only";

import { hasActiveBlueprint } from "@kg/db";
import { withReader } from "@/lib/db";
import { getCachedBlueprint } from "@/lib/queries/cached-reference";
import type { LoadFailure } from "@/lib/queries/load-failure";
import {
  blueprintMissingFailure,
  toLoadFailure,
} from "@/lib/queries/load-failure";
import type { PlanPageData } from "@/lib/queries/plan";
import { readPlan } from "@/lib/queries/plan";

export type PlanResult =
  | { ok: true; data: PlanPageData }
  | LoadFailure;

/**
 * 计划页取数。
 *
 * 只有蓝图走 "use cache"；错题统计 / 习惯 / 预测分仍然每请求重读。
 * 缓存函数失败时按 PPR-only 回退，页面照常读库。
 */
export async function loadPlan(today?: string): Promise<PlanResult> {
  try {
    const blueprint = await getCachedBlueprint().catch(() => null);

    const data = withReader((db) => {
      if (!hasActiveBlueprint(db)) return null;
      return readPlan(db, {
        today,
        ...(blueprint ? { blueprint } : {}),
      });
    });
    if (data === null) return blueprintMissingFailure();

    return { ok: true, data };
  } catch (error) {
    return toLoadFailure(error);
  }
}
