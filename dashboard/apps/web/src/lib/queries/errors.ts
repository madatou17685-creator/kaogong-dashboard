import "server-only";

import type { DatabaseSync } from "node:sqlite";
import {
  getWrongClusters,
  getWrongDebt,
  getWrongTagStats,
  loadActiveBlueprint,
  resolveExamPresetByName,
} from "@kg/db";
import type {
  ExamPresetId,
  WrongClusterRow,
  WrongDebtModuleRow,
  WrongDebtSummary,
  WrongTagStats,
} from "@kg/db";

export interface ErrorsPageData {
  /** 计算 tracking_days / 账龄用的时间点 */
  asOf: number;
  debt: WrongDebtSummary;
  /** 按活跃数降序；数据库仍保留 7 类原名 */
  moduleDistribution: WrongDebtModuleRow[];
  clusters: WrongClusterRow[];
  /** Top10 的成员数合计；用于说明「不是 849」 */
  clusterTopSum: number;
  tagStats: WrongTagStats;
  /** 标签表有数据；false 时页面提示先跑 --errors */
  tagsReady: boolean;
  /** 当前蓝图匹配的考情预设 ID（用于模块快捷子科入口） */
  activePresetId: ExamPresetId | null;
}

/**
 * T4.7 一次性取数。
 *
 * 两个口径必须分开：
 *   - 负债/模块分布：wrong_questions，按 question_id 去重，合计 = 849；
 *   - Top 聚类：wrong_question_tags 的叶子成员，多标签，合计 = 1,268 次，
 *     覆盖 824 道唯一题；另有 25 道只挂父节点，标签表整体覆盖 849 道，
 *     不能相加当负债总数。
 */
export function readErrorsPage(
  db: DatabaseSync,
  now: number = Date.now(),
): ErrorsPageData {
  const debt = getWrongDebt(db, now);
  const moduleDistribution = [...debt.moduleDistribution].sort((a, b) => {
    if (b.active !== a.active) return b.active - a.active;
    return a.module.localeCompare(b.module);
  });
  const clusters = getWrongClusters(db, 10);
  const tagStats = getWrongTagStats(db);

  let activePresetId: ExamPresetId | null = null;
  try {
    activePresetId = resolveExamPresetByName(loadActiveBlueprint(db).name).id;
  } catch {
    activePresetId = null;
  }

  return {
    asOf: now,
    debt,
    moduleDistribution,
    clusters,
    clusterTopSum: clusters.reduce((sum, row) => sum + row.n, 0),
    tagStats,
    tagsReady: tagStats.leafRows > 0,
    activePresetId,
  };
}
