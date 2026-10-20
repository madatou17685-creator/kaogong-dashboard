import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import {
  loadActiveBlueprint,
  type ActiveBlueprint,
  type BlueprintModuleRow,
} from "@kg/db";
import { withReader } from "@/lib/db";

/**
 * 只缓存不可变参考数据：蓝图与计划周次。
 *
 * 不缓存 sync_runs / dataAsOf / 任何统计数字；这些必须每请求重读。
 * 保存蓝图后由 settings action 调用 revalidateTag("blueprint")。
 *
 * node:sqlite 返回的是 null-prototype 对象，不能直接作为 "use cache"
 * 的输出（RSC 会报 "Only plain objects..."）。因此缓存 plain snapshot，
 * 在 cached 函数外重建 Map。
 */
export interface BlueprintSnapshot {
  id: number;
  name: string;
  examDate: string | null;
  totalQuestions: number;
  durationMin: number | null;
  modules: BlueprintModuleRow[];
  topLevel: BlueprintModuleRow[];
}

async function getCachedBlueprintSnapshot(): Promise<BlueprintSnapshot> {
  "use cache";
  cacheLife("max");
  cacheTag("blueprint");

  return withReader((db) => {
    const blueprint = loadActiveBlueprint(db);
    return {
      id: blueprint.id,
      name: blueprint.name,
      examDate: blueprint.examDate,
      totalQuestions: blueprint.totalQuestions,
      durationMin: blueprint.durationMin,
      modules: blueprint.modules.map((module) => ({ ...module })),
      topLevel: blueprint.topLevel.map((module) => ({ ...module })),
    };
  });
}

export async function getCachedBlueprint(): Promise<ActiveBlueprint> {
  const snapshot = await getCachedBlueprintSnapshot();

  const childrenByParent = new Map<string, BlueprintModuleRow[]>();
  for (const module of snapshot.modules) {
    if (module.parentModule === null) continue;
    const list = childrenByParent.get(module.parentModule) ?? [];
    list.push(module);
    childrenByParent.set(module.parentModule, list);
  }

  const effectiveQ = new Map<string, number>();
  for (const parent of snapshot.topLevel) {
    const childSum = (childrenByParent.get(parent.module) ?? []).reduce(
      (sum, child) => sum + child.questionCount,
      0,
    );
    effectiveQ.set(parent.module, parent.questionCount - childSum);
  }

  return { ...snapshot, childrenByParent, effectiveQ };
}

export interface CachedPlanWeek {
  week_no: number;
  start_date: string;
  end_date: string;
  theme: string;
  target_sets: number;
  target_questions: number | null;
  note: string | null;
}

export async function getCachedPlanWeeks(): Promise<CachedPlanWeek[]> {
  "use cache";
  cacheLife("max");
  cacheTag("plan");

  return withReader((db) => {
    const rows = db
      .prepare(
        `SELECT week_no, start_date, end_date, theme,
                target_sets, target_questions, note
           FROM plan_weeks
          ORDER BY week_no`,
      )
      .all() as unknown as CachedPlanWeek[];

    // 转成普通对象，避免 null-prototype 进入 RSC 缓存
    return rows.map((row) => ({
      week_no: Number(row.week_no),
      start_date: String(row.start_date),
      end_date: String(row.end_date),
      theme: String(row.theme),
      target_sets: Number(row.target_sets),
      target_questions:
        row.target_questions === null ? null : Number(row.target_questions),
      note: row.note === null ? null : String(row.note),
    }));
  });
}
