/**
 * 覆盖率与收缩正确率（T2.2）
 *
 * 硬约束（ADR D19 / D5）：
 *   1. 每个节点只用自己的 answer_count / question_count；
 *      **禁止 sum 子节点**。报告树不是分区，子节点会交叉重叠
 *      （实测 63 个父节点里 19 个父 < 子之和，资料分析 244 vs 489）。
 *   2. 总计只加 depth=0 六个模块：1,699 / 28,663。
 *   3. 收缩正确率：
 *        prior = 最近 answer_count >= 30 祖先的 correct_ratio/100，否则 0.60
 *        shrunk = (correct_count + prior × 20) / (answer_count + 20)
 *      k=20。唯物史观实测 53.3147%。
 *
 * 本文件只读，使用 openReader()；快照取最新一条（captured_at DESC, id DESC）。
 */
import type { DatabaseSync } from "node:sqlite";
import { getLatestSnapshot } from "../repo/reports.ts";
import { readCachedQuery } from "./read-cache.ts";

/** 报告六模块的展示顺序（与任务书 §1.2 一致） */
export const REPORT_MODULE_ORDER = [
  "政治理论",
  "常识判断",
  "言语理解与表达",
  "数量关系",
  "判断推理",
  "资料分析",
] as const;

export const SHRINK_K = 20;
export const PRIOR_MIN_N = 30;
export const DEFAULT_PRIOR = 0.6;

export interface CoverageNode {
  keypointId: number;
  parentId: number | null;
  name: string;
  path: string;
  depth: number;
  /** depth=0 根节点名；用于模块归组与 ROI 的 effective_q 查找 */
  module: string;
  /** 报告已答（answer_count） */
  n: number;
  /** 报告正确数（D17 反算值） */
  correct: number;
  /** 大纲题库量（question_count） */
  q: number;
  /** n / q；q=0 时为 null */
  coverage: number | null;
  /** 原始正确率（0-1）；n=0 时为 null，避免把「未接触」显示成 0% */
  rawAccuracy: number | null;
  /** 贝叶斯收缩正确率（0-1） */
  shrunkAccuracy: number;
  /** 先验正确率（0-1） */
  prior: number;
  priorFrom: string | null;
  priorN: number | null;
  /** 目标正确率（0-1） */
  target: number;
  /** max(0, target - shrunkAccuracy)，0-1 */
  gap: number;
  /** 是否叶子（当前快照内没有子节点） */
  isLeaf: boolean;
  childrenCount: number;
}

/** 纯函数：贝叶斯收缩正确率（0-1） */
export function shrinkAccuracy(
  correct: number,
  answered: number,
  prior: number,
  k: number = SHRINK_K,
): number {
  return (correct + prior * k) / (answered + k);
}

/** 纯函数：缺口不为负（target 达成时返回 0） */
export function gapAgainstTarget(shrunk: number, target: number): number {
  return Math.max(0, target - shrunk);
}

/** 纯函数：覆盖率；q=0 返回 null，n=0 且 q>0 返回 0（不是 NaN） */
export function coverageRatio(
  answered: number,
  bank: number,
): number | null {
  return bank > 0 ? answered / bank : null;
}

export interface CoverageAggregateNode {
  keypointId: number;
  parentId: number | null;
  depth: number;
  n: number;
  q: number;
}

/**
 * 纯函数：只加 depth=0 的合计。
 * 这是「父节点不 sum 子节点」的唯一允许聚合方式；中间层会交叉重叠。
 */
export function summarizeDepth0(
  nodes: readonly CoverageAggregateNode[],
): { answered: number; bank: number; coverage: number | null } {
  const roots = nodes.filter((n) => n.depth === 0);
  const answered = roots.reduce((sum, n) => sum + n.n, 0);
  const bank = roots.reduce((sum, n) => sum + n.q, 0);
  return { answered, bank, coverage: coverageRatio(answered, bank) };
}

export interface CoverageTotals {
  snapshotId: number;
  capturedAt: number;
  /** 报告顶层累计答题（3,230） */
  reportAnswerCount: number;
  /** 报告顶层累计正确（2,305） */
  reportCorrectCount: number;
  /** 六模块 answer_count 之和（1,699） */
  outlineAnswered: number;
  /** 六模块 question_count 之和（28,663） */
  outlineBank: number;
  /** 1,699 / 30,510 = 5.94%；outlineBank=0 时为 null（不伪造 0%） */
  coverage: number | null;
  /** 报告累计答题中落在大纲外的部分（1,531） */
  outsideOutline: number;
}

interface StatRow {
  keypoint_id: number;
  parent_id: number | null;
  name: string;
  path: string;
  depth: number;
  answer_count: number | null;
  correct_count: number | null;
  question_count: number | null;
  correct_ratio: number | null;
  target_ratio: number | null;
}

interface PriorInfo {
  prior: number;
  from: string | null;
  n: number | null;
}

function numberOrZero(v: number | null | undefined): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

function buildPrior(
  row: StatRow,
  byId: Map<number, StatRow>,
): PriorInfo {
  let parentId = row.parent_id;
  while (parentId !== null) {
    const parent = byId.get(parentId);
    if (!parent) break;
    const n = numberOrZero(parent.answer_count);
    if (n >= PRIOR_MIN_N && parent.correct_ratio !== null) {
      return {
        prior: parent.correct_ratio / 100,
        from: parent.name,
        n,
      };
    }
    parentId = parent.parent_id;
  }
  return { prior: DEFAULT_PRIOR, from: null, n: null };
}

function buildTarget(
  row: StatRow,
  byId: Map<number, StatRow>,
): number {
  if (row.target_ratio !== null) return row.target_ratio / 100;
  let parentId = row.parent_id;
  while (parentId !== null) {
    const parent = byId.get(parentId);
    if (!parent) break;
    if (parent.target_ratio !== null) return parent.target_ratio / 100;
    parentId = parent.parent_id;
  }
  return 0;
}

function rootOf(row: StatRow, byId: Map<number, StatRow>): StatRow {
  let current = row;
  const seen = new Set<number>();
  while (current.parent_id !== null) {
    if (seen.has(current.keypoint_id)) break;
    seen.add(current.keypoint_id);
    const parent = byId.get(current.parent_id);
    if (!parent) break;
    current = parent;
  }
  return current;
}

/**
 * 返回最新快照的全部 305 个节点（扁平）。
 * UI 可用 parentId 自行组树；本函数不做子节点求和。
 */
export function getCoverageTree(db: DatabaseSync): CoverageNode[] {
  return readCachedQuery(db, "coverageTree", () => {
    const snapshot = getLatestSnapshot(db);
    if (!snapshot) return [];

    const rows = db
      .prepare(
        `SELECT keypoint_id, parent_id, name, path, depth,
                answer_count, correct_count, question_count,
                correct_ratio, target_ratio
           FROM keypoint_stats
          WHERE snapshot_id = ?
          ORDER BY depth, path`,
      )
      .all(snapshot.id) as unknown as StatRow[];

    const byId = new Map(rows.map((r) => [r.keypoint_id, r]));
    const childrenCount = new Map<number, number>();
    for (const row of rows) {
      if (row.parent_id === null) continue;
      childrenCount.set(row.parent_id, (childrenCount.get(row.parent_id) ?? 0) + 1);
    }

    return rows.map((row) => {
      const n = numberOrZero(row.answer_count);
      const correct = numberOrZero(row.correct_count);
      const q = numberOrZero(row.question_count);
      const priorInfo = buildPrior(row, byId);
      const shrunk = shrinkAccuracy(correct, n, priorInfo.prior);
      const target = buildTarget(row, byId);
      const root = rootOf(row, byId);
      const children = childrenCount.get(row.keypoint_id) ?? 0;

      return {
        keypointId: row.keypoint_id,
        parentId: row.parent_id,
        name: row.name,
        path: row.path,
        depth: row.depth,
        module: root.name,
        n,
        correct,
        q,
        coverage: coverageRatio(n, q),
        rawAccuracy:
          n > 0 && row.correct_ratio !== null ? row.correct_ratio / 100 : null,
        shrunkAccuracy: shrunk,
        prior: priorInfo.prior,
        priorFrom: priorInfo.from,
        priorN: priorInfo.n,
        target,
        gap: Math.max(0, target - shrunk),
        isLeaf: children === 0,
        childrenCount: children,
      };
    });
  });
}

/** 六模块（depth=0），按任务书顺序；未知模块追加在后 */
export function getModuleCoverage(db: DatabaseSync): CoverageNode[] {
  const rootModules = getCoverageTree(db).filter((n) => n.depth === 0);
  const order = new Map<string, number>(
    REPORT_MODULE_ORDER.map((name, i) => [name, i]),
  );
  return rootModules.sort((a, b) => {
    const ai = order.get(a.name) ?? Number.MAX_SAFE_INTEGER;
    const bi = order.get(b.name) ?? Number.MAX_SAFE_INTEGER;
    if (ai !== bi) return ai - bi;
    return a.name.localeCompare(b.name);
  });
}

/**
 * 覆盖总量（只加 depth=0）。
 * 注意：reportAnswerCount 是账号累计 3,230，outlineAnswered 是六模块 1,699；
 * 两者并排展示，不能互相替代（D4）。
 */
export function getCoverageTotals(db: DatabaseSync): CoverageTotals | null {
  const snapshot = getLatestSnapshot(db);
  if (!snapshot) return null;
  const modules = getModuleCoverage(db);
  const totals = summarizeDepth0(modules);
  const reportAnswerCount = numberOrZero(snapshot.answer_count);
  return {
    snapshotId: snapshot.id,
    capturedAt: snapshot.captured_at,
    reportAnswerCount,
    reportCorrectCount: numberOrZero(snapshot.correct_count),
    outlineAnswered: totals.answered,
    outlineBank: totals.bank,
    coverage: totals.coverage,
    outsideOutline: Math.max(0, reportAnswerCount - totals.answered),
  };
}
