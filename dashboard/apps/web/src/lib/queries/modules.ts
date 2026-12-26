import "server-only";

import type { DatabaseSync } from "node:sqlite";
import {
  filterKeypointRows,
  getLeafPriority,
  getModulePriority,
  getSpeedSummary,
  KEYPOINT_PAGE_SIZE,
  loadActiveBlueprint,
  parseKeypointFilterParams,
  parseKeypointListParams,
  paginateKeypoints,
  resolveExamPresetByName,
  sortKeypointRows,
} from "@kg/db";
import type {
  ExamPresetId,
  KeypointFilterParams,
  KeypointListParams,
  KeypointPriorityRow,
  ModulePriorityRow,
  ModuleSpeedRow,
  SortDir,
} from "@kg/db";
import type { TreemapDatum } from "@/components/charts/module-treemap";
import { REPORT_MODULE_ORDER } from "@kg/db";
import type { KeypointDrawerItem } from "@/lib/keypoint-drawer";
import { buildKeypointDrawerItems } from "@/lib/queries/keypoint-drawer";

export interface ModuleCardData {
  module: string;
  n: number;
  q: number;
  /** 作答正确率 correct/answer_count（报告口径） */
  accuracy: number | null;
  target: number;
  /** 缺口 = max(0, target − 收缩正确率)，与 ROI 同源（D21） */
  gap: number;
  coverage: number | null;
  /** 秒/卷面题（last60 均值） */
  secondsPerPaperQuestion: number | null;
  /** 单场卷面得分率 correct/question_count（last60） */
  paperScoreRate: number | null;
  /** 该模块 last60 的卷面题量 */
  speedPaperQuestions: number;
  roi: number;
  /** 该模块是否在报告树里 */
  present: boolean;
  /** 该模块 n>0 的叶子考点数（详情页入口提示） */
  keypointCount: number;
}

export interface ModulesPageData {
  cards: ModuleCardData[];
  treemap: TreemapDatum[];
  leaves: KeypointPriorityRow[];
  filteredLeaves: KeypointPriorityRow[];
  pageRows: KeypointPriorityRow[];
  /** 抽屉数据：全部叶子预算，客户端 Map 查表，零请求 */
  drawerItems: KeypointDrawerItem[];
  params: KeypointListParams;
  filters: KeypointFilterParams;
  totalPages: number;
  lowSampleCount: number;
  totalLowSampleCount: number;
  hasSnapshot: boolean;
  activePresetId: ExamPresetId | null;
}

const REQUESTED_ORDER = REPORT_MODULE_ORDER;

/**
 * 模块卡数据映射（MOD-01 抽出，总览页与模块详情页共用）。
 *
 * 报告行缺失时保留单场速度，但 present=false；页面据此显示「无报告数据」
 * 而不是把单场口径伪装成报告口径。
 */
export function moduleCardFrom(
  module: string,
  report: ModulePriorityRow | undefined,
  fast: ModuleSpeedRow | undefined,
  keypointCount: number,
): ModuleCardData {
  if (!report || report.missing) {
    return {
      module,
      n: 0,
      q: 0,
      accuracy: null,
      target: 0,
      gap: 0,
      coverage: null,
      secondsPerPaperQuestion: fast?.secondsPerPaperQuestion ?? null,
      paperScoreRate: fast?.paperScoreRate ?? null,
      speedPaperQuestions: fast?.paperQuestions ?? 0,
      roi: 0,
      present: false,
      keypointCount,
    };
  }
  return {
    module,
    n: report.n,
    q: report.q,
    accuracy: report.rawAccuracy,
    target: report.target,
    gap: report.gap,
    coverage: report.coverage,
    secondsPerPaperQuestion: fast?.secondsPerPaperQuestion ?? null,
    paperScoreRate: fast?.paperScoreRate ?? null,
    speedPaperQuestions: fast?.paperQuestions ?? 0,
    roi: report.roi,
    present: true,
    keypointCount,
  };
}

/**
 * 模块与考点页取数（T4.3）。
 *
 * 卡片顺序固定为报告大纲顺序（政治→资料），不按 ROI 排：
 * 卡片是「掌握度面板」，顺序变化会让每周对比失去参照。
 */
export function readModules(
  db: DatabaseSync,
  rawParams: {
    sort?: string | string[];
    dir?: string | string[];
    page?: string | string[];
    module?: string | string[];
    sample?: string | string[];
    gap?: string | string[];
    q?: string | string[];
  },
): ModulesPageData {
  const parsed = parseKeypointListParams(rawParams);
  const filters = parseKeypointFilterParams(rawParams);
  const leaves = getLeafPriority(db);
  const filteredLeaves = filterKeypointRows(leaves, filters);

  const sorted = sortKeypointRows(filteredLeaves, parsed.sort, parsed.dir as SortDir);
  const paginated = paginateKeypoints(sorted, parsed.page, KEYPOINT_PAGE_SIZE);
  const drawerItems = buildKeypointDrawerItems(db, leaves);

  const priority: ModulePriorityRow[] = getModulePriority(db);
  const byModule = new Map(priority.map((row) => [row.module, row]));

  const speed = getSpeedSummary(db, "last60");
  const speedByModule = new Map(speed.modules.map((row) => [row.module, row]));
  const leafCountByModule = new Map<string, number>();
  for (const row of leaves) {
    leafCountByModule.set(
      row.module,
      (leafCountByModule.get(row.module) ?? 0) + 1,
    );
  }

  const cards: ModuleCardData[] = REQUESTED_ORDER.map((module) =>
    moduleCardFrom(
      module,
      byModule.get(module),
      speedByModule.get(module),
      leafCountByModule.get(module) ?? 0,
    ),
  );

  // Treemap 只取 depth=0 六模块；面积用大纲题库量 q。
  const treemap: TreemapDatum[] = cards
    .filter((card) => card.present)
    .map((card) => ({
      name: card.module,
      questionCount: card.q,
      coverage: card.coverage,
      gap: card.gap,
    }));

  let activePresetId: ExamPresetId | null = null;
  try {
    activePresetId = resolveExamPresetByName(loadActiveBlueprint(db).name).id;
  } catch {
    activePresetId = null;
  }

  return {
    cards,
    treemap,
    leaves,
    filteredLeaves,
    pageRows: paginated.rows,
    drawerItems,
    params: { ...parsed, page: paginated.page },
    filters,
    totalPages: paginated.totalPages,
    lowSampleCount: filteredLeaves.filter((row) => row.lowSample).length,
    totalLowSampleCount: leaves.filter((row) => row.lowSample).length,
    hasSnapshot: cards.some((card) => card.present),
    activePresetId,
  };
}

export type ModulesResult =
  | { ok: true; data: ModulesPageData }
  | { ok: false; detail: string };
