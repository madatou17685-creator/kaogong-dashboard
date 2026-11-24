/**
 * 缺口与 ROI（T2.3）
 *
 * ROI 定义（ADR D21）：
 *
 *   prior   = 最近 n>=30 祖先的 correct_ratio/100，否则 0.60
 *   shrunk  = (correct + prior×20) / (n+20)
 *   gap     = max(0, target/100 − shrunk)
 *   share   = node.q / module.q
 *   unans   = max(0, node.q − n)
 *   ROI     = gap × effective_q(module) × share / (1 + ln(1+unans))
 *
 * effective_q = 蓝图父行 q − Σ 子行 q：
 *   政治 15 / 常识 5 / 言语 30 / 数量 15 / 判断 45 / 资料 20。
 *
 * 为什么不用完整蓝图 q：报告树不含数字推理的题目级拆分，
 * 数量能被报告数据覆盖的题量只有 15（20 − 数字推理 5）。
 * projection 才用完整 q，两者不可互换（用户已确认）。
 *
 * 只取叶子节点（无子节点）且 n>0；n=0 单列「未接触」。
 * ROI 只用于排序，不对外显示绝对值。
 */
import type { DatabaseSync } from "node:sqlite";
import {
  REPORT_MODULE_ORDER,
  gapAgainstTarget,
  getCoverageTree,
  type CoverageNode,
} from "./coverage.ts";
import { readCachedQuery } from "./read-cache.ts";

export interface BlueprintModuleRow {
  module: string;
  parentModule: string | null;
  questionCount: number;
  targetAccuracy: number;
  sortOrder: number;
  note: string | null;
}

export interface ActiveBlueprint {
  id: number;
  name: string;
  examDate: string | null;
  totalQuestions: number;
  durationMin: number | null;
  modules: BlueprintModuleRow[];
  topLevel: BlueprintModuleRow[];
  childrenByParent: Map<string, BlueprintModuleRow[]>;
  /** 一级模块的 effective_q = parent.q − Σ child.q */
  effectiveQ: Map<string, number>;
}

interface BlueprintHeadRow {
  id: number;
  name: string;
  exam_date: string | null;
  total_questions: number;
  duration_min: number | null;
}

interface BlueprintModuleDbRow {
  module: string;
  parent_module: string | null;
  question_count: number;
  target_accuracy: number;
  sort_order: number;
  note: string | null;
}

/**
 * active 蓝图缺失：数据未初始化，不是数据库打不开。
 *
 * 用 code + name 双标识，避免 RSC/打包边界上 instanceof 失效；
 * 页面层据此渲染「蓝图未初始化」而不是「数据库不可用」。
 */
export class NoActiveBlueprintError extends Error {
  readonly code = "NO_ACTIVE_BLUEPRINT";

  constructor(message = "未找到 active 蓝图；先跑 npm run db:migrate") {
    super(message);
    this.name = "NoActiveBlueprintError";
  }
}

/**
 * active 蓝图是否存在。
 *
 * 页面 loader 先查这个再读重查询：蓝图缺失是「数据未初始化」，
 * 不应该以异常形式穿过 RSC/Suspense 边界（会让已流出的空态不 reveal）。
 */
export function hasActiveBlueprint(db: DatabaseSync): boolean {
  const row = db
    .prepare("SELECT 1 AS ok FROM blueprints WHERE is_active = 1 LIMIT 1")
    .get() as { ok: number } | undefined;
  return row !== undefined;
}

/**
 * 读取唯一 active 蓝图，并校验父子题量。
 *
 * 放在 priority.ts 是因为 ROI 的 effective_q 由它计算；
 * projection 也复用同一个 loader，避免两处各写一套校验。
 */
export function loadActiveBlueprint(db: DatabaseSync): ActiveBlueprint {
  return readCachedQuery(db, "activeBlueprint", () => {
    const head = db
      .prepare(
        `SELECT id, name, exam_date, total_questions, duration_min
           FROM blueprints WHERE is_active = 1
          ORDER BY id LIMIT 1`,
      )
      .get() as unknown as BlueprintHeadRow | undefined;

    if (!head) {
      throw new NoActiveBlueprintError();
    }

    const rows = db
      .prepare(
        `SELECT module, parent_module, question_count, target_accuracy, sort_order, note
           FROM blueprint_modules
          WHERE blueprint_id = ?
          ORDER BY sort_order, module`,
      )
      .all(head.id) as unknown as BlueprintModuleDbRow[];

    if (rows.length === 0) {
      throw new Error(`蓝图 ${head.id} 没有模块行`);
    }

    const modules: BlueprintModuleRow[] = rows.map((r) => ({
      module: r.module,
      parentModule: r.parent_module,
      questionCount: r.question_count,
      targetAccuracy: r.target_accuracy,
      sortOrder: r.sort_order,
      note: r.note,
    }));

    const topLevel = modules.filter((m) => m.parentModule === null);
    const childrenByParent = new Map<string, BlueprintModuleRow[]>();
    for (const m of modules) {
      if (m.parentModule === null) continue;
      const list = childrenByParent.get(m.parentModule) ?? [];
      list.push(m);
      childrenByParent.set(m.parentModule, list);
    }

    const topNames = new Set(topLevel.map((m) => m.module));
    for (const child of modules) {
      if (child.parentModule !== null && !topNames.has(child.parentModule)) {
        throw new Error(
          `蓝图子行 ${child.module} 的 parent_module=${child.parentModule} 不存在`,
        );
      }
    }

    const effectiveQ = new Map<string, number>();
    for (const parent of topLevel) {
      const children = childrenByParent.get(parent.module) ?? [];
      const childSum = children.reduce((sum, c) => sum + c.questionCount, 0);
      if (childSum > parent.questionCount) {
        throw new Error(
          `蓝图父行 ${parent.module} 的子行题量和 ${childSum} 超过父行 ${parent.questionCount}`,
        );
      }
      effectiveQ.set(parent.module, parent.questionCount - childSum);
    }

    const topSum = topLevel.reduce((sum, m) => sum + m.questionCount, 0);
    if (topSum !== head.total_questions) {
      throw new Error(
        `蓝图一级模块题量和 ${topSum} != total_questions ${head.total_questions}`,
      );
    }

    return {
      id: head.id,
      name: head.name,
      examDate: head.exam_date,
      totalQuestions: head.total_questions,
      durationMin: head.duration_min,
      modules,
      topLevel,
      childrenByParent,
      effectiveQ,
    };
  });
}

export interface ModulePriorityRow {
  module: string;
  n: number;
  q: number;
  correct: number;
  coverage: number | null;
  rawAccuracy: number | null;
  shrunkAccuracy: number;
  target: number;
  gap: number;
  unanswered: number;
  /** ROI 用的 effective_q（父行 − 子行） */
  blueprintQ: number;
  /** 完整蓝图题量（仅展示；projection 用） */
  blueprintFullQ: number;
  roi: number;
  missing: boolean;
}

export interface KeypointPriorityRow {
  rank: number;
  keypointId: number;
  name: string;
  path: string;
  module: string;
  n: number;
  correct: number;
  q: number;
  rawAccuracy: number | null;
  shrunkAccuracy: number;
  target: number;
  gap: number;
  coverage: number | null;
  unanswered: number;
  /** node.q / module.q */
  share: number;
  /** 模块根节点的题库量 */
  moduleQ: number;
  /** ROI 用的 effective_q */
  blueprintQ: number;
  /** 完整蓝图题量 */
  blueprintFullQ: number;
  roi: number;
  priorFrom: string | null;
  priorN: number | null;
  lowSample: boolean;
}

export interface UnseenKeypointRow {
  keypointId: number;
  name: string;
  path: string;
  module: string;
  n: 0;
  q: number;
  coverage: number | null;
  target: number;
  shrunkAccuracy: number;
  gap: number;
  priorFrom: string | null;
  priorN: number | null;
}

/**
 * 纯函数：ROI 排序指数。
 * gap 是比例（0-1），effectiveQ 是题量，share 是比例，unans 是题量；
 * 分母 1+ln(1+unans)。只用于排序，不是分数。
 */
export function roiScore(
  gap: number,
  effectiveQ: number,
  share: number,
  unanswered: number,
): number {
  if (gap <= 0 || effectiveQ <= 0 || share <= 0) return 0;
  return (gap * effectiveQ * share) / (1 + Math.log(1 + unanswered));
}

function resolveEffectiveQ(
  parent: BlueprintModuleRow,
  children: readonly BlueprintModuleRow[],
  moduleNode: CoverageNode | undefined,
  tree: readonly CoverageNode[],
): number {
  if (children.length === 0) return parent.questionCount;
  if (!moduleNode) {
    const childSum = children.reduce((sum, c) => sum + c.questionCount, 0);
    return Math.max(0, parent.questionCount - childSum);
  }
  let missingChildSum = 0;
  for (const child of children) {
    const existsInTree = tree.some(
      (n) => n.parentId === moduleNode.keypointId && n.name === child.module,
    );
    if (!existsInTree) {
      missingChildSum += child.questionCount;
    }
  }
  return Math.max(0, parent.questionCount - missingChildSum);
}

function resolveBlueprintTarget(
  node: CoverageNode,
  blueprint: ActiveBlueprint,
): number {
  const children = blueprint.childrenByParent.get(node.module) ?? [];
  for (const child of children) {
    if (
      node.name === child.module ||
      node.path.includes(` > ${child.module}`)
    ) {
      if (child.targetAccuracy > 0) return child.targetAccuracy / 100;
    }
  }
  const parent = blueprint.topLevel.find((m) => m.module === node.module);
  if (parent && parent.targetAccuracy > 0) {
    return parent.targetAccuracy / 100;
  }
  return node.target;
}

function sortRootModules(tree: readonly CoverageNode[]): CoverageNode[] {
  const order = new Map<string, number>(
    REPORT_MODULE_ORDER.map((name, i) => [name, i]),
  );
  return tree
    .filter((n) => n.depth === 0)
    .sort((a, b) => {
      const ai = order.get(a.name) ?? Number.MAX_SAFE_INTEGER;
      const bi = order.get(b.name) ?? Number.MAX_SAFE_INTEGER;
      if (ai !== bi) return ai - bi;
      return a.name.localeCompare(b.name);
    });
}

/**
 * 模块级 ROI。
 *
 * 优先读取蓝图配置的 target_accuracy 计算缺口；若报告树已包含子模块直接节点，
 * 则保留父模块完整题量（不再错误扣除子模块题量）。
 */
export function getModulePriority(db: DatabaseSync): ModulePriorityRow[] {
  const blueprint = loadActiveBlueprint(db);
  const tree = getCoverageTree(db);
  const modules = sortRootModules(tree);
  const byName = new Map(modules.map((m) => [m.name, m]));

  const rows: ModulePriorityRow[] = blueprint.topLevel.map((parent) => {
    const node = byName.get(parent.module);
    const children = blueprint.childrenByParent.get(parent.module) ?? [];
    const effectiveQ = resolveEffectiveQ(parent, children, node, tree);

    if (!node) {
      return {
        module: parent.module,
        n: 0,
        q: 0,
        correct: 0,
        coverage: null,
        rawAccuracy: null,
        shrunkAccuracy: 0,
        target: parent.targetAccuracy / 100,
        gap: 0,
        unanswered: 0,
        blueprintQ: effectiveQ,
        blueprintFullQ: parent.questionCount,
        roi: 0,
        missing: true,
      };
    }

    const target =
      parent.targetAccuracy > 0 ? parent.targetAccuracy / 100 : node.target;
    const gap = gapAgainstTarget(node.shrunkAccuracy, target);
    const unanswered = Math.max(0, node.q - node.n);
    return {
      module: node.name,
      n: node.n,
      q: node.q,
      correct: node.correct,
      coverage: node.coverage,
      rawAccuracy: node.rawAccuracy,
      shrunkAccuracy: node.shrunkAccuracy,
      target,
      gap,
      unanswered,
      blueprintQ: effectiveQ,
      blueprintFullQ: parent.questionCount,
      roi: roiScore(gap, effectiveQ, 1, unanswered),
      missing: false,
    };
  });

  return rows.sort((a, b) => {
    if (b.roi !== a.roi) return b.roi - a.roi;
    return a.module.localeCompare(b.module);
  });
}

/**
 * 叶子考点 ROI（n>0）。
 *
 * 叶子 = 当前快照内没有子节点。目标优先取蓝图模块/子模块 target_accuracy。
 */
export function getLeafPriority(db: DatabaseSync): KeypointPriorityRow[] {
  const blueprint = loadActiveBlueprint(db);
  const tree = getCoverageTree(db);
  const modules = sortRootModules(tree);
  const moduleByName = new Map(modules.map((m) => [m.name, m]));

  const effectiveQByModule = new Map<string, number>();
  for (const parent of blueprint.topLevel) {
    const children = blueprint.childrenByParent.get(parent.module) ?? [];
    effectiveQByModule.set(
      parent.module,
      resolveEffectiveQ(parent, children, moduleByName.get(parent.module), tree),
    );
  }

  const rows: Omit<KeypointPriorityRow, "rank">[] = [];

  for (const node of tree) {
    if (!node.isLeaf || node.n <= 0) continue;
    const moduleNode = moduleByName.get(node.module);
    if (!moduleNode) continue;
    if (moduleNode.q <= 0) continue;
    if (node.q > moduleNode.q) {
      throw new Error(
        `考点 ${node.path} 的 question_count ${node.q} 超过模块 ${node.module} 的 ${moduleNode.q}`,
      );
    }

    const effectiveQ = effectiveQByModule.get(node.module) ?? 0;
    const share = node.q / moduleNode.q;
    const unanswered = Math.max(0, node.q - node.n);
    const target = resolveBlueprintTarget(node, blueprint);
    const gap = gapAgainstTarget(node.shrunkAccuracy, target);
    const roi = roiScore(gap, effectiveQ, share, unanswered);

    rows.push({
      keypointId: node.keypointId,
      name: node.name,
      path: node.path,
      module: node.module,
      n: node.n,
      correct: node.correct,
      q: node.q,
      rawAccuracy: node.rawAccuracy,
      shrunkAccuracy: node.shrunkAccuracy,
      target,
      gap,
      coverage: node.coverage,
      unanswered,
      share,
      moduleQ: moduleNode.q,
      blueprintQ: effectiveQ,
      blueprintFullQ: blueprint.topLevel.find((m) => m.module === node.module)
        ?.questionCount ?? 0,
      roi,
      priorFrom: node.priorFrom,
      priorN: node.priorN,
      lowSample: node.n < 10,
    });
  }

  rows.sort((a, b) => {
    if (b.roi !== a.roi) return b.roi - a.roi;
    return a.keypointId - b.keypointId;
  });

  return rows.map((row, i) => ({ ...row, rank: i + 1 }));
}

/** Top-N 叶子考点；默认 10。排序稳定：ROI DESC, keypoint_id ASC */
export function getTopRoi(db: DatabaseSync, limit = 10): KeypointPriorityRow[] {
  return getLeafPriority(db).slice(0, Math.max(0, limit));
}

/**
 * n=0 的叶子，单独作为「未接触」。
 * 不参与 Top10，也不计算 ROI；只给覆盖/先验/缺口，供计划页决定先学什么。
 */
export function getUnseenKeypoints(db: DatabaseSync): UnseenKeypointRow[] {
  const blueprint = hasActiveBlueprint(db) ? loadActiveBlueprint(db) : null;
  const tree = getCoverageTree(db);
  return tree
    .filter((n) => n.isLeaf && n.n === 0)
    .map((n) => {
      const target = blueprint ? resolveBlueprintTarget(n, blueprint) : n.target;
      return {
        keypointId: n.keypointId,
        name: n.name,
        path: n.path,
        module: n.module,
        n: 0 as const,
        q: n.q,
        coverage: n.coverage,
        target,
        shrunkAccuracy: n.shrunkAccuracy,
        gap: gapAgainstTarget(n.shrunkAccuracy, target),
        priorFrom: n.priorFrom,
        priorN: n.priorN,
      };
    })
    .sort((a, b) => {
      if (a.module !== b.module) return a.module.localeCompare(b.module);
      if (b.q !== a.q) return b.q - a.q;
      return a.keypointId - b.keypointId;
    });
}
