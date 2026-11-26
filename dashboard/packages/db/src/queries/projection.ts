/**
 * 蓝图折算分（T2.4 / 江苏A 切换 2026-10-30）
 *
 * 公式（ADR D2）：
 *   score = Σ(题量 × 正确率) / Σ题量 × 100
 *
 * 蓝图的父子语义（0007 江苏A）：
 *   - 一级模块行是完整题量（数量 20、判断 45）；
 *   - 数字推理（5）是从数量父行拆出的子行，报告树有同名直接子节点；
 *   - 父行剩余题量 = parent.q − Σ child.q（数量 20−5=15，即数学运算）；
 *   - 剩余部分正确率 = (parent.correct − Σ child.correct) /
 *     (parent.n − Σ child.n)，不能用「父正确率 × 剩余题量」代替，
 *     否则会把数字推理的 87.5% 重复算进数学；
 *   - 无子行的父模块直接用报告模块正确率（判断 45 不再拆科学推理）。
 *
 * 模块正确率默认用**原始值**；可通过 accuracyMode='shrunk' 切换。
 * 本文件只读。
 */
import type { DatabaseSync } from "node:sqlite";
import { resolveExamPresetByName } from "../exam-presets.ts";
import { getCoverageTree, shrinkAccuracy } from "./coverage.ts";
import type { CoverageNode } from "./coverage.ts";
import { loadActiveBlueprint } from "./priority.ts";

export type ProjectionAccuracyMode = "raw" | "shrunk";
/**
 * report：报告树有数据；session/zero/scenario 保留在类型里只为兼容旧调用，
 * 江苏A 口径下应为 0（无单场回退、无科学推理情景）。
 */
export type ProjectionSource = "report" | "session" | "zero" | "scenario";

export interface ProjectionLine {
  module: string;
  parentModule: string | null;
  questionCount: number;
  accuracy: number;
  source: ProjectionSource;
  /** report 模块/子节点的 n；zero/scenario 为 null */
  n: number | null;
  contribution: number;
  /** 是否为「父行扣除子行后的剩余题量」 */
  residual: boolean;
  note: string | null;
}

export interface ProjectionMissing {
  module: string;
  questionCount: number;
  reason: string;
}

export interface ProjectionResult {
  accuracyMode: ProjectionAccuracyMode;
  blueprintId: number;
  blueprintName: string;
  totalQuestions: number;
  weightedCorrect: number;
  score: number;
  /** 按考区预设分值权重估算的折算分（仅供参考，非官方公布权重） */
  estimatedWeightedScore: number;
  estimatedWeightNote: string;
  lines: ProjectionLine[];
  missing: ProjectionMissing[];
  sourceCounts: Record<ProjectionSource, number>;
}

export interface WeightedProjectionPart {
  questionCount: number;
  accuracy: number;
  weight: number;
}

/** 纯函数：按估算单题分值加权，归一化到 100 分制 */
export function weightedProjectionScore(
  parts: readonly WeightedProjectionPart[],
): number {
  const denom = parts.reduce(
    (sum, p) => sum + p.questionCount * p.weight,
    0,
  );
  if (denom <= 0) return 0;
  const numer = parts.reduce(
    (sum, p) => sum + p.questionCount * p.weight * p.accuracy,
    0,
  );
  return (numer / denom) * 100;
}

export interface ProjectionOptions {
  accuracyMode?: ProjectionAccuracyMode;
}

export interface ProjectionPart {
  questionCount: number;
  accuracy: number;
}

/** 纯函数：Σ(q×acc)/Σq×100 */
export function projectionScore(
  parts: readonly ProjectionPart[],
): number {
  const total = parts.reduce((sum, p) => sum + p.questionCount, 0);
  if (total <= 0) return 0;
  const weighted = parts.reduce(
    (sum, p) => sum + p.questionCount * p.accuracy,
    0,
  );
  return (weighted / total) * 100;
}

/**
 * 纯函数：父行减子行后的剩余正确率。
 * 分母 <= 0 时回退父行正确率（避免除零和负数）。
 */
export function residualAccuracy(
  parentCorrect: number,
  parentN: number,
  childCorrect: number,
  childN: number,
  fallback: number,
): number {
  const n = parentN - childN;
  if (n <= 0) return fallback;
  return Math.max(0, parentCorrect - childCorrect) / n;
}

function sourceAccuracy(
  node: CoverageNode | undefined,
  mode: ProjectionAccuracyMode,
): number | null {
  if (!node) return null;
  const value = mode === "raw" ? node.rawAccuracy : node.shrunkAccuracy;
  return value === null ? null : value;
}

function pushLine(
  result: ProjectionResult,
  line: ProjectionLine,
): void {
  result.lines.push(line);
  result.sourceCounts[line.source] += 1;
  result.weightedCorrect += line.contribution;
}

/**
 * 折算分：active 蓝图 + 最新报告树。
 *
 * 江苏A 预期 7 行：政治 15 / 常识 5 / 言语 30 / 数量剩余 15 /
 * 数字推理 5 / 判断 45 / 资料 20；sourceCounts.report=7，missing=[]。
 */
export function getProjection(
  db: DatabaseSync,
  options: ProjectionOptions = {},
): ProjectionResult {
  const accuracyMode: ProjectionAccuracyMode = options.accuracyMode ?? "raw";

  const blueprint = loadActiveBlueprint(db);
  const tree = getCoverageTree(db);
  const moduleByName = new Map(
    tree.filter((n) => n.depth === 0).map((n) => [n.name, n]),
  );

  const preset = resolveExamPresetByName(blueprint.name);
  const weightByModule = new Map(
    preset.modules.map((m) => [m.module, m.estimatedPointWeight]),
  );

  const result: ProjectionResult = {
    accuracyMode,
    blueprintId: blueprint.id,
    blueprintName: blueprint.name,
    totalQuestions: blueprint.totalQuestions,
    weightedCorrect: 0,
    score: 0,
    estimatedWeightedScore: 0,
    estimatedWeightNote: `${preset.shortLabel} 估算单题权重归一化（非官方公布权重）`,
    lines: [],
    missing: [],
    sourceCounts: { report: 0, session: 0, zero: 0, scenario: 0 },
  };

  for (const parent of blueprint.topLevel) {
    const moduleNode = moduleByName.get(parent.module);
    const moduleAcc = sourceAccuracy(moduleNode, accuracyMode);
    const children = blueprint.childrenByParent.get(parent.module) ?? [];

    if (children.length === 0) {
      if (moduleNode && moduleAcc !== null) {
        pushLine(result, {
          module: parent.module,
          parentModule: null,
          questionCount: parent.questionCount,
          accuracy: moduleAcc,
          source: "report",
          n: moduleNode.n,
          contribution: parent.questionCount * moduleAcc,
          residual: false,
          note: null,
        });
      } else {
        pushLine(result, {
          module: parent.module,
          parentModule: null,
          questionCount: parent.questionCount,
          accuracy: 0,
          source: "zero",
          n: null,
          contribution: 0,
          residual: false,
          note: "报告树无该模块，按 0 计",
        });
        result.missing.push({
          module: parent.module,
          questionCount: parent.questionCount,
          reason: "报告树无该模块",
        });
      }
      continue;
    }

    // 先算子行（报告直接子节点），再反算父行剩余。
    let childQ = 0;
    let childN = 0;
    let childCorrect = 0;
    const childLines: Array<{
      child: typeof children[number];
      line: ProjectionLine;
    }> = [];

    for (const child of children) {
      childQ += child.questionCount;
      const node = moduleNode
        ? tree.find(
            (n) =>
              n.parentId === moduleNode.keypointId && n.name === child.module,
          )
        : undefined;
      const acc = sourceAccuracy(node, accuracyMode);
      if (node && acc !== null) {
        childN += node.n;
        childCorrect += node.correct;
        childLines.push({
          child,
          line: {
            module: child.module,
            parentModule: parent.module,
            questionCount: child.questionCount,
            accuracy: acc,
            source: "report",
            n: node.n,
            contribution: child.questionCount * acc,
            residual: false,
            note: null,
          },
        });
      } else {
        const hasNodeWithoutAnswers = Boolean(node);
        childLines.push({
          child,
          line: {
            module: child.module,
            parentModule: parent.module,
            questionCount: child.questionCount,
            accuracy: 0,
            source: "zero",
            n: null,
            contribution: 0,
            residual: false,
            note: hasNodeWithoutAnswers
              ? "报告树尚无作答（n=0），按 0 计"
              : "报告树无该子节点，按 0 计",
          },
        });
        result.missing.push({
          module: child.module,
          questionCount: child.questionCount,
          reason: hasNodeWithoutAnswers
            ? "报告树尚无作答（n=0）"
            : "报告树无该子节点",
        });
      }
    }

    const residualQ = parent.questionCount - childQ;
    if (residualQ > 0) {
      if (moduleNode && moduleAcc !== null) {
        const residualN = moduleNode.n - childN;
        const rawResidual = residualAccuracy(
          moduleNode.correct,
          moduleNode.n,
          childCorrect,
          childN,
          moduleAcc,
        );
        const acc =
          accuracyMode === "shrunk" && residualN > 0
            ? shrinkAccuracy(
                Math.max(
                  0,
                  Math.min(residualN, moduleNode.correct - childCorrect),
                ),
                residualN,
                moduleNode.prior,
              )
            : rawResidual;
        pushLine(result, {
          module: parent.module,
          parentModule: null,
          questionCount: residualQ,
          accuracy: acc,
          source: "report",
          n: residualN > 0 ? residualN : moduleNode.n,
          contribution: residualQ * acc,
          residual: true,
          note: `扣除子专项后的剩余题量（子行合计 ${childQ}）`,
        });
      } else {
        pushLine(result, {
          module: parent.module,
          parentModule: null,
          questionCount: residualQ,
          accuracy: 0,
          source: "zero",
          n: null,
          contribution: 0,
          residual: true,
          note: "报告树无该模块，按 0 计",
        });
        result.missing.push({
          module: parent.module,
          questionCount: residualQ,
          reason: "报告树无该模块",
        });
      }
    }

    for (const { line } of childLines) pushLine(result, line);
  }

  // 与纯函数 projectionScore 共用同一公式：Σ(q×acc)/Σq×100
  result.score = projectionScore(result.lines);
  result.estimatedWeightedScore = weightedProjectionScore(
    result.lines.map((line) => ({
      questionCount: line.questionCount,
      accuracy: line.accuracy,
      weight: weightByModule.get(line.module) ?? 1,
    })),
  );
  return result;
}
