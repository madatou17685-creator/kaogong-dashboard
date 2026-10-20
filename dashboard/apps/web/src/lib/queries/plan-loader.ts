import "server-only";

import { withReader } from "@/lib/db";
import { getCachedBlueprint, getCachedPlanWeeks } from "@/lib/queries/cached-reference";
import type { PlanPageData } from "@/lib/queries/plan";
import { readPlan } from "@/lib/queries/plan";

export type PlanResult =
  | { ok: true; data: PlanPageData }
  | { ok: false; detail: string };

/**
 * 计划页取数。
 *
 * 只有蓝图与 plan_weeks 走 "use cache"；daily_rollup / sessions / 错题统计
 * 仍然每请求重读。缓存函数失败时按 PPR-only 回退，页面照常读库。
 */
export async function loadPlan(today?: string): Promise<PlanResult> {
  try {
    const [blueprint, weeks] = await Promise.all([
      getCachedBlueprint().catch(() => null),
      getCachedPlanWeeks().catch(() => null),
    ]);

    return {
      ok: true,
      data: withReader((db) =>
        readPlan(db, {
          today,
          ...(blueprint ? { blueprint } : {}),
          ...(weeks ? { weeks } : {}),
        }),
      ),
    };
  } catch (error) {
    return {
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}
