/**
 * 模块 → 二级考点 → 叶子考点下钻（MOD-01）
 *
 * 硬约束（ADR D19 / D5 / D21）：
 *   1. 每个节点只用自己的 answer_count / question_count；
 *      二级分支与子考点会交叉，**禁止把分支的 n / q / 正确率相加**。
 *      本文件只做「按 path 归属」的叶子计数（树的成员关系是分区，可相加），
 *      不产生任何跨节点的题量/正确率汇总值。
 *   2. 未接触（n=0）不显示成 0% 正确率，也不参与 ROI；
 *      单独走 getUnseenKeypoints。
 *   3. 模块级 n / q / 目标 / 缺口 / ROI 复用 getModulePriority，
 *      保证与 /modules 模块卡同源，不另算一套。
 *   4. 单场 speed 只是行为参考，字段原样透传，不参与报告口径。
 *
 * 只读。
 */
import type { DatabaseSync } from "node:sqlite";
import {
  getCoverageTree,
  REPORT_MODULE_ORDER,
  type CoverageNode,
} from "./coverage.ts";
import {
  getLeafPriority,
  getModulePriority,
  getUnseenKeypoints,
  type KeypointPriorityRow,
  type ModulePriorityRow,
  type UnseenKeypointRow,
} from "./priority.ts";
import { getSpeedSummary, type ModuleSpeedRow } from "./speed.ts";

/**
 * 纯函数：path 是否等于 prefix 或以 `${prefix} > ` 开头。
 *
 * 必须带 ` > `：单纯 startsWith("数量关系") 会把「数量关系式」这类
 * 兄弟路径误算进来。path 格式由 repo/sessions.ts flatten 固定。
 */
export function isWithinPath(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix} > `);
}

export interface ModuleBranchRow {
  keypointId: number;
  name: string;
  path: string;
  /** 二级分支自己的报告已答（不来自子节点） */
  n: number;
  /** 二级分支自己的大纲题库量 */
  q: number;
  correct: number;
  rawAccuracy: number | null;
  shrunkAccuracy: number;
  target: number;
  gap: number;
  coverage: number | null;
  /** branch.q / module.q；模块 q=0 时为 null。分支会交叉，占比不可相加 */
  share: number | null;
  /** 直接子节点数（来自报告树） */
  childrenCount: number;
  /** 后代叶子数（含「二级分支自己就是叶子」的情况） */
  leafCount: number;
  /** 后代叶子中 n>0 的数量 */
  answeredLeafCount: number;
  /** 后代叶子中 n=0 的数量 */
  unseenLeafCount: number;
}

export interface ModuleKeypointDetail {
  module: string;
  /** 蓝图/report 模块行，与模块卡同源；模块不在报告树时 missing=true */
  priority: ModulePriorityRow;
  /** 报告树里的 depth=0 根节点；缺失时为 null */
  node: CoverageNode | null;
  branches: ModuleBranchRow[];
  /** 该模块 n>0 的叶子，已按 ROI 降序 */
  leaves: KeypointPriorityRow[];
  /** 该模块 n=0 的叶子，按题库量降序 */
  unseen: UnseenKeypointRow[];
  /** 最近 60 套单场口径；只作行为参考 */
  speed: ModuleSpeedRow | null;
}

interface LeafCounts {
  leafCount: number;
  answeredLeafCount: number;
  unseenLeafCount: number;
}

function countLeaves(
  tree: readonly CoverageNode[],
  branchPath: string,
): LeafCounts {
  let leafCount = 0;
  let answeredLeafCount = 0;
  let unseenLeafCount = 0;

  for (const node of tree) {
    if (!node.isLeaf) continue;
    if (!isWithinPath(node.path, branchPath)) continue;
    leafCount += 1;
    if (node.n > 0) answeredLeafCount += 1;
    else unseenLeafCount += 1;
  }

  return { leafCount, answeredLeafCount, unseenLeafCount };
}

function toBranch(
  tree: readonly CoverageNode[],
  node: CoverageNode,
  moduleQ: number,
): ModuleBranchRow {
  const counts = countLeaves(tree, node.path);
  return {
    keypointId: node.keypointId,
    name: node.name,
    path: node.path,
    n: node.n,
    q: node.q,
    correct: node.correct,
    rawAccuracy: node.rawAccuracy,
    shrunkAccuracy: node.shrunkAccuracy,
    target: node.target,
    gap: node.gap,
    coverage: node.coverage,
    share: moduleQ > 0 ? node.q / moduleQ : null,
    childrenCount: node.childrenCount,
    leafCount: counts.leafCount,
    answeredLeafCount: counts.answeredLeafCount,
    unseenLeafCount: counts.unseenLeafCount,
  };
}

/**
 * 单个模块的下钻数据。
 *
 * 未知模块（不在六模块顺序里）返回 null；模块在蓝图但报告树缺失时
 * 返回 branches/leaves/unseen 为空的 detail，让页面走空态而不是造假。
 */
export function getModuleKeypointDetail(
  db: DatabaseSync,
  moduleName: string,
): ModuleKeypointDetail | null {
  if (!(REPORT_MODULE_ORDER as readonly string[]).includes(moduleName)) {
    return null;
  }

  const priority = getModulePriority(db).find(
    (row) => row.module === moduleName,
  );
  if (!priority) return null;

  const tree = getCoverageTree(db);
  const node =
    tree.find((row) => row.depth === 0 && row.name === moduleName) ?? null;
  const moduleQ = node?.q ?? 0;

  const branches = node
    ? tree
        .filter((row) => row.depth === 1 && row.module === moduleName)
        .map((row) => toBranch(tree, row, moduleQ))
        .sort((a, b) => {
          if (b.gap !== a.gap) return b.gap - a.gap;
          if (b.q !== a.q) return b.q - a.q;
          return a.keypointId - b.keypointId;
        })
    : [];

  const leaves = getLeafPriority(db).filter(
    (row) => row.module === moduleName,
  );
  const unseen = getUnseenKeypoints(db).filter(
    (row) => row.module === moduleName,
  );
  const speed =
    getSpeedSummary(db, "last60").modules.find(
      (row) => row.module === moduleName,
    ) ?? null;

  return {
    module: moduleName,
    priority,
    node,
    branches,
    leaves,
    unseen,
    speed,
  };
}
