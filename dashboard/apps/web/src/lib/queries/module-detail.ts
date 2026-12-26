import "server-only";

import type { DatabaseSync } from "node:sqlite";
import {
  getLatestSnapshot,
  getModuleKeypointDetail,
  hasActiveBlueprint,
  isWithinPath,
  KEYPOINT_PAGE_SIZE,
  loadActiveBlueprint,
  paginateKeypoints,
  parseKeypointListParams,
  resolveExamPresetByName,
  sortKeypointRows,
} from "@kg/db";
import type {
  ExamPresetId,
  KeypointListParams,
  KeypointPriorityRow,
  ModuleBranchRow,
  ModuleKeypointDetail,
  UnseenKeypointRow,
} from "@kg/db";
import type { KeypointDrawerItem } from "@/lib/keypoint-drawer";
import { buildKeypointDrawerItems } from "@/lib/queries/keypoint-drawer";
import {
  filterKeypointRowsByPath,
  type ModulePathMatchMode,
} from "@/lib/module-path-filter";
import type { LoadFailure } from "@/lib/queries/load-failure";
import {
  blueprintMissingFailure,
  toLoadFailure,
} from "@/lib/queries/load-failure";
import { moduleCardFrom, type ModuleCardData } from "@/lib/queries/modules";
import { withReader } from "@/lib/db";

export interface ModuleUnseenRow extends UnseenKeypointRow {
  /** 所属二级考点名；报告树异常时为「其他」 */
  branchName: string;
  branchId: number | null;
}

export interface ModuleDetailParams extends KeypointListParams {
  /** 当前筛选的二级考点 id；null = 全部 */
  branchId: number | null;
  /** 教程考点路径筛选；null = 无 */
  path: string | null;
  pathMode: Exclude<ModulePathMatchMode, "none"> | null;
}

export interface ModuleDetailPageData {
  module: ModuleKeypointDetail;
  card: ModuleCardData;
  branches: ModuleBranchRow[];
  activeBranch: ModuleBranchRow | null;
  /** 该模块全部 n>0 叶子（抽屉的兄弟考点来自这里） */
  leaves: KeypointPriorityRow[];
  /** 当前二级筛选后的叶子 */
  visibleLeaves: KeypointPriorityRow[];
  pageRows: KeypointPriorityRow[];
  unseen: ModuleUnseenRow[];
  drawerItems: KeypointDrawerItem[];
  params: ModuleDetailParams;
  totalPages: number;
  lowSampleCount: number;
  /** 教程 path 筛选结果；无 path 时为 null */
  pathFilter: {
    path: string;
    mode: Exclude<ModulePathMatchMode, "none">;
    matched: number;
  } | null;
  /** 报告快照毫秒时间戳；页面用 formatDate 上屏 */
  snapshotCapturedAt: number | null;
  activePresetId: ExamPresetId | null;
}

function firstParam(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseBranchId(raw: string | undefined): number | null {
  if (raw === undefined || !/^\d+$/.test(raw)) return null;
  return Number(raw);
}

/**
 * 模块详情取数（MOD-01）。
 *
 * 口径约束：
 *   - 叶子/未接触只按 module 与 path 归属筛选，不跨节点加总；
 *   - 排序白名单复用 parseKeypointListParams / sortKeypointRows；
 *   - branch 只接受当前模块的二级考点 id，非法值静默回退「全部」；
 *   - 抽屉数据只为该模块全部叶子预算（点击行、切换兄弟考点零请求）。
 */
export function readModuleDetail(
  db: DatabaseSync,
  moduleName: string,
  rawParams: {
    sort?: string | string[];
    dir?: string | string[];
    page?: string | string[];
    branch?: string | string[];
    path?: string | string[];
  },
): ModuleDetailPageData {
  const detail = getModuleKeypointDetail(db, moduleName);
  if (!detail) {
    throw new Error(`active 蓝图或报告树缺少模块：${moduleName}`);
  }

  const listParams = parseKeypointListParams(rawParams);
  const rawBranch = firstParam(rawParams.branch);
  const pathResult = filterKeypointRowsByPath(
    detail.leaves,
    firstParam(rawParams.path),
  );
  const hasPath = pathResult.path !== null;
  // path 优先于 branch：两者同时存在时不叠加二级筛选，避免空表。
  const parsedBranchId = hasPath ? null : parseBranchId(rawBranch);
  const activeBranch =
    parsedBranchId === null
      ? null
      : (detail.branches.find(
          (branch) => branch.keypointId === parsedBranchId,
        ) ?? null);
  const branchFallback =
    !hasPath && rawBranch !== undefined && activeBranch === null;

  const visibleLeaves = hasPath
    ? pathResult.rows
    : activeBranch
      ? detail.leaves.filter((row) => isWithinPath(row.path, activeBranch.path))
      : detail.leaves;
  const sorted = sortKeypointRows(
    visibleLeaves,
    listParams.sort,
    listParams.dir,
  );
  const paginated = paginateKeypoints(
    sorted,
    listParams.page,
    KEYPOINT_PAGE_SIZE,
  );

  const unseen: ModuleUnseenRow[] = detail.unseen.map((row) => {
    const branch = detail.branches.find((candidate) =>
      isWithinPath(row.path, candidate.path),
    );
    return {
      ...row,
      branchName: branch?.name ?? "其他",
      branchId: branch?.keypointId ?? null,
    };
  });

  const snapshot = getLatestSnapshot(db);
  const pathMode =
    pathResult.path === null
      ? null
      : (pathResult.mode as Exclude<ModulePathMatchMode, "none">);

  return {
    module: detail,
    card: moduleCardFrom(
      moduleName,
      detail.priority,
      detail.speed ?? undefined,
      detail.leaves.length,
    ),
    branches: detail.branches,
    activeBranch,
    leaves: detail.leaves,
    visibleLeaves,
    pageRows: paginated.rows,
    unseen,
    drawerItems: buildKeypointDrawerItems(db, detail.leaves),
    params: {
      sort: listParams.sort,
      dir: listParams.dir,
      page: paginated.page,
      branchId: activeBranch?.keypointId ?? null,
      path: pathResult.path,
      pathMode,
      fallback: listParams.fallback || branchFallback,
    },
    totalPages: paginated.totalPages,
    lowSampleCount: visibleLeaves.filter((row) => row.lowSample).length,
    pathFilter:
      pathResult.path === null
        ? null
        : {
            path: pathResult.path,
            mode: pathMode!,
            matched: pathResult.rows.length,
          },
    snapshotCapturedAt: snapshot?.captured_at ?? null,
    activePresetId: (() => {
      try {
        return resolveExamPresetByName(loadActiveBlueprint(db).name).id;
      } catch {
        return null;
      }
    })(),
  };
}

export type ModuleDetailResult =
  | { ok: true; data: ModuleDetailPageData }
  | LoadFailure;

export function loadModuleDetail(
  moduleName: string,
  rawParams: {
    sort?: string | string[];
    dir?: string | string[];
    page?: string | string[];
    branch?: string | string[];
  },
): ModuleDetailResult {
  try {
    const data = withReader((db) => {
      if (!hasActiveBlueprint(db)) return null;
      return readModuleDetail(db, moduleName, rawParams);
    });
    if (data === null) return blueprintMissingFailure();
    return { ok: true, data };
  } catch (error) {
    return toLoadFailure(error);
  }
}
