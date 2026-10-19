/**
 * 蓝图折算分（T2.4）
 *
 * 公式（ADR D2）：
 *   score = Σ(题量 × 正确率) / Σ题量 × 100
 *
 * 蓝图的父子语义（0004）：
 *   - 一级模块行是完整题量（数量 15、判断 25）；
 *   - 数字推理/科学推理是从父行拆出的子行；
 *   - projection 先算剩余题量 = parent.q − Σ child.q，
 *     剩余部分用报告模块正确率；子行按情景取 0 / 单场 / 假设值。
 *   - 缺失模块默认按 0（A 方案）；B 方案只把数字推理替换为单场 28%。
 *
 * 模块正确率默认用**原始值**（n 都 ≥51，D5 收缩只做敏感性分析）；
 * 可通过 accuracyMode='shrunk' 切换。
 *
 * 本文件只读。
 */
import type { DatabaseSync } from "node:sqlite";
import { getCoverageTree, getModuleCoverage } from "./coverage.ts";
import type { CoverageNode } from "./coverage.ts";
import { loadActiveBlueprint } from "./priority.ts";

export type ProjectionMethod = "A" | "B";
export type ProjectionAccuracyMode = "raw" | "shrunk";
export type ProjectionSource = "report" | "session" | "zero" | "scenario";

export interface SingleSessionStats {
  sessions: number;
  questions: number;
  correct: number;
  accuracy: number | null;
}

export interface ProjectionLine {
  module: string;
  parentModule: string | null;
  questionCount: number;
  accuracy: number;
  source: ProjectionSource;
  /** report 模块的 n；session 为作答题次；zero/scenario 为 null */
  n: number | null;
  /** 仅 session 来源：涉及场次数 */
  sessions: number | null;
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
  method: ProjectionMethod;
  accuracyMode: ProjectionAccuracyMode;
  blueprintId: number;
  blueprintName: string;
  totalQuestions: number;
  weightedCorrect: number;
  score: number;
  lines: ProjectionLine[];
  missing: ProjectionMissing[];
  sourceCounts: Record<ProjectionSource, number>;
}

export interface ProjectionOptions {
  method?: ProjectionMethod;
  accuracyMode?: ProjectionAccuracyMode;
  /**
   * 科推情景值（0-1）。默认 0；传 0.6 用于「科推设为 60%」情景。
   * 该来源会标成 scenario，不是真实数据。
   */
  scienceAccuracy?: number;
}

/** 纯函数测试用的六模块正确率（0-1） */
export interface ModuleAccuracyInput {
  politics: number;
  common: number;
  verbal: number;
  quantity: number;
  judgment: number;
  data: number;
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

/** 固定广东 90 题蓝图；数字推理/科学推理各 5，从父行拆出 */
const FIXED_BLUEPRINT = {
  politics: 8,
  common: 7,
  verbal: 15,
  digital: 5,
  math: 10,
  science: 5,
  judgmentOther: 20,
  data: 20,
} as const;

function fixedParts(
  acc: ModuleAccuracyInput,
  digitalAccuracy: number,
  scienceAccuracy: number,
): ProjectionPart[] {
  return [
    { questionCount: FIXED_BLUEPRINT.politics, accuracy: acc.politics },
    { questionCount: FIXED_BLUEPRINT.common, accuracy: acc.common },
    { questionCount: FIXED_BLUEPRINT.verbal, accuracy: acc.verbal },
    { questionCount: FIXED_BLUEPRINT.digital, accuracy: digitalAccuracy },
    { questionCount: FIXED_BLUEPRINT.math, accuracy: acc.quantity },
    { questionCount: FIXED_BLUEPRINT.science, accuracy: scienceAccuracy },
    { questionCount: FIXED_BLUEPRINT.judgmentOther, accuracy: acc.judgment },
    { questionCount: FIXED_BLUEPRINT.data, accuracy: acc.data },
  ];
}

/** 纯函数：A 方案（数推/科推均 0） */
export function projectionA(acc: ModuleAccuracyInput): number {
  return projectionScore(fixedParts(acc, 0, 0));
}

/** 纯函数：B 方案（数推用给定值，默认 0.28；科推 0） */
export function projectionB(
  acc: ModuleAccuracyInput,
  digitalAccuracy: number = 0.28,
): number {
  return projectionScore(fixedParts(acc, digitalAccuracy, 0));
}

/** 纯函数：科推情景（如 0.6） */
export function projectionScience(
  acc: ModuleAccuracyInput,
  digitalAccuracy: number,
  scienceAccuracy: number,
): number {
  return projectionScore(
    fixedParts(acc, digitalAccuracy, scienceAccuracy),
  );
}

/** 某个单场考点名（如数字推理/科学推理）的跨场统计 */
export function getSingleSessionKeypointStats(
  db: DatabaseSync,
  name: string,
): SingleSessionStats {
  const row = db
    .prepare(
      `SELECT COUNT(DISTINCT session_id) AS sessions,
              COALESCE(SUM(question_count), 0) AS questions,
              COALESCE(SUM(correct_count), 0) AS correct
         FROM session_keypoints
        WHERE name = ?`,
    )
    .get(name) as unknown as {
    sessions: number;
    questions: number;
    correct: number;
  };

  return {
    sessions: Number(row.sessions),
    questions: Number(row.questions),
    correct: Number(row.correct),
    accuracy: row.questions > 0 ? row.correct / row.questions : null,
  };
}

export function getDigitalReasoningStats(db: DatabaseSync): SingleSessionStats {
  return getSingleSessionKeypointStats(db, "数字推理");
}

function pushLine(
  result: ProjectionResult,
  line: ProjectionLine,
): void {
  result.lines.push(line);
  result.sourceCounts[line.source] += 1;
  result.weightedCorrect += line.contribution;
}

function reportAccuracy(
  node: CoverageNode | undefined,
  mode: ProjectionAccuracyMode,
): number | null {
  if (!node) return null;
  const value = mode === "raw" ? node.rawAccuracy : node.shrunkAccuracy;
  return value === null ? null : value;
}

/**
 * 折算分。
 *
 * method='A'（默认）：数字推理/科学推理均按 0。
 * method='B'：数字推理用单场 28%（9 场 / 50 题 / 对 14），科学推理仍 0。
 * scienceAccuracy=0.6：科推情景值，来源标 scenario。
 */
export function getProjection(
  db: DatabaseSync,
  options: ProjectionOptions = {},
): ProjectionResult {
  const method: ProjectionMethod = options.method ?? "A";
  const accuracyMode: ProjectionAccuracyMode = options.accuracyMode ?? "raw";
  const scienceAccuracy = options.scienceAccuracy ?? 0;

  const blueprint = loadActiveBlueprint(db);
  const coverageTree = getCoverageTree(db);
  const coverageByName = new Map(coverageTree.map((n) => [n.name, n]));
  const modules = getModuleCoverage(db);
  const moduleByName = new Map(modules.map((n) => [n.name, n]));
  const digital = method === "B" ? getDigitalReasoningStats(db) : null;

  const result: ProjectionResult = {
    method,
    accuracyMode,
    blueprintId: blueprint.id,
    blueprintName: blueprint.name,
    totalQuestions: blueprint.totalQuestions,
    weightedCorrect: 0,
    score: 0,
    lines: [],
    missing: [],
    sourceCounts: { report: 0, session: 0, zero: 0, scenario: 0 },
  };

  for (const parent of blueprint.topLevel) {
    const reportModule = moduleByName.get(parent.module);
    const moduleAcc = reportAccuracy(reportModule, accuracyMode);
    const children = blueprint.childrenByParent.get(parent.module) ?? [];
    const childQ = children.reduce((sum, c) => sum + c.questionCount, 0);
    const residualQ = parent.questionCount - childQ;

    // 父行扣除子行后的剩余部分：数量=10（数学运算）、判断=20（非科推）。
    if (residualQ > 0) {
      if (moduleAcc !== null && reportModule) {
        pushLine(result, {
          module: parent.module,
          parentModule: null,
          questionCount: residualQ,
          accuracy: moduleAcc,
          source: "report",
          n: reportModule.n,
          sessions: null,
          contribution: residualQ * moduleAcc,
          residual: childQ > 0,
          note:
            childQ > 0
              ? `扣除子专项后的剩余题量（子行合计 ${childQ}）`
              : null,
        });
      } else {
        pushLine(result, {
          module: parent.module,
          parentModule: null,
          questionCount: residualQ,
          accuracy: 0,
          source: "zero",
          n: null,
          sessions: null,
          contribution: 0,
          residual: childQ > 0,
          note: "报告树无该模块，按 0 计",
        });
        result.missing.push({
          module: parent.module,
          questionCount: residualQ,
          reason: "报告树无该模块",
        });
      }
    }

    for (const child of children) {
      if (child.module === "数字推理") {
        if (method === "B" && digital && digital.accuracy !== null) {
          pushLine(result, {
            module: child.module,
            parentModule: parent.module,
            questionCount: child.questionCount,
            accuracy: digital.accuracy,
            source: "session",
            n: digital.questions,
            sessions: digital.sessions,
            contribution: child.questionCount * digital.accuracy,
            residual: false,
            note: "单场口径：仅用于折算分，不进入模块卡/缺口/ROI",
          });
        } else {
          pushLine(result, {
            module: child.module,
            parentModule: parent.module,
            questionCount: child.questionCount,
            accuracy: 0,
            source: "zero",
            n: null,
            sessions: null,
            contribution: 0,
            residual: false,
            note:
              method === "A"
                ? "A 方案：缺失模块按 0"
                : "单场无数字推理数据，按 0",
          });
          result.missing.push({
            module: child.module,
            questionCount: child.questionCount,
            reason: method === "A" ? "A 方案按 0" : "单场无数据",
          });
        }
        continue;
      }

      if (child.module === "科学推理") {
        if (scienceAccuracy > 0) {
          pushLine(result, {
            module: child.module,
            parentModule: parent.module,
            questionCount: child.questionCount,
            accuracy: scienceAccuracy,
            source: "scenario",
            n: null,
            sessions: null,
            contribution: child.questionCount * scienceAccuracy,
            residual: false,
            note: "情景假设，不是真实数据",
          });
        } else {
          pushLine(result, {
            module: child.module,
            parentModule: parent.module,
            questionCount: child.questionCount,
            accuracy: 0,
            source: "zero",
            n: null,
            sessions: null,
            contribution: 0,
            residual: false,
            note: "任何数据源均为 0 条，按 0 计",
          });
          result.missing.push({
            module: child.module,
            questionCount: child.questionCount,
            reason: "任何数据源均为 0 条",
          });
        }
        continue;
      }

      // 通用子行：若报告树里恰好有同名节点，用报告值；否则 0。
      const node = coverageByName.get(child.module);
      const acc = reportAccuracy(node, accuracyMode);
      if (node && acc !== null) {
        pushLine(result, {
          module: child.module,
          parentModule: parent.module,
          questionCount: child.questionCount,
          accuracy: acc,
          source: "report",
          n: node.n,
          sessions: null,
          contribution: child.questionCount * acc,
          residual: false,
          note: null,
        });
      } else {
        pushLine(result, {
          module: child.module,
          parentModule: parent.module,
          questionCount: child.questionCount,
          accuracy: 0,
          source: "zero",
          n: null,
          sessions: null,
          contribution: 0,
          residual: false,
          note: "报告树无该子节点，按 0 计",
        });
        result.missing.push({
          module: child.module,
          questionCount: child.questionCount,
          reason: "报告树无该子节点",
        });
      }
    }
  }

  // 与纯函数 projectionScore 共用同一公式：Σ(q×acc)/Σq×100
  result.score = projectionScore(result.lines);
  return result;
}
