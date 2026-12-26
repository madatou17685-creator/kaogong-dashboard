import "server-only";

import type { DatabaseSync } from "node:sqlite";
import {
  getHabits,
  getProjection,
  getTopRoi,
  getWrongClusters,
  getWrongDebt,
  loadActiveBlueprint,
  resolveExamPresetByName,
  todayShanghai,
} from "@kg/db";
import type {
  ExamPresetId,
  HabitSummary,
  KeypointPriorityRow,
  ProjectionResult,
  RecentSessionRow,
  WrongClusterRow,
  WrongDebtSummary,
  ActiveBlueprint,
} from "@kg/db";
import { readLatestIncompleteSession } from "@/lib/queries/incomplete-session";
import {
  filterExamRelevantKeypoints,
  getNonExamCourseKeys,
} from "@/lib/exam-course-filter";
import type { ScenarioLine, ScenarioSource } from "@/lib/projection-scenario";

const DAY_MS = 86_400_000;

export interface PlanPageData {
  today: string;
  examDate: string | null;
  /** examDate − today；考期为空时 null；已过考期为负数 */
  daysLeft: number | null;
  /** active 蓝图总题量 */
  totalQuestions: number;
  /** 当前蓝图匹配的考情预设 ID */
  activePresetId: ExamPresetId;
  topRoi: KeypointPriorityRow[];
  /** 错题叶子聚类 Top1，用于「待复习错题」的定点建议；不是负债总数 */
  clusters: WrongClusterRow[];
  debt: WrongDebtSummary;
  habits: HabitSummary;
  projection: ProjectionResult | null;
  scenarioLines: ScenarioLine[];
  /** 最近一条未完成场次（江苏A 优先，用于「已开卷未作答」提示） */
  latestIncomplete: RecentSessionRow | null;
}

function toUtcMs(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

function dayDiff(from: string, to: string): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

function daysLeft(today: string, examDate: string | null): number | null {
  if (examDate === null) return null;
  return dayDiff(today, examDate);
}

function buildScenarioLines(
  projection: ProjectionResult | null,
): ScenarioLine[] {
  if (!projection) return [];

  const keyByModule: Record<string, string> = {
    政治理论: "politics",
    常识判断: "common",
    言语理解与表达: "verbal",
    数量关系: "math",
    数字推理: "digital",
    判断推理: "judgment",
    科学推理: "science",
    资料分析: "data",
  };

  return projection.lines
    .filter((line) => line.questionCount > 0)
    .map((line) => {
      const isMathResidual = line.module === "数量关系" && line.residual;
      const isJudgmentResidual = line.module === "判断推理" && line.residual;
      const key = isMathResidual
        ? "math"
        : isJudgmentResidual
          ? "judgment"
          : (keyByModule[line.module] ??
            (line.residual ? `${line.module}-residual` : line.module));
      const label = isMathResidual
        ? "数学运算（数量剩余）"
        : isJudgmentResidual
          ? "判断推理（图推与逻辑）"
          : line.module;
      const source: ScenarioSource =
        line.source === "report" ? "report" : "zero";
      return {
        key,
        label,
        questionCount: line.questionCount,
        accuracy: line.accuracy,
        source,
        note: line.note ?? undefined,
      };
    });
}

/**
 * 计划页一次性取数。
 */
export function readPlan(
  db: DatabaseSync,
  options: {
    today?: string;
    /** 由 "use cache" 包装注入；测试/脚本不传时仍走 db */
    blueprint?: ActiveBlueprint;
  } = {},
): PlanPageData {
  const today = options.today ?? todayShanghai();
  const blueprint = options.blueprint ?? loadActiveBlueprint(db);
  const now = Date.parse(`${today}T12:00:00+08:00`);

  let projection: ProjectionResult | null = null;
  try {
    projection = getProjection(db);
  } catch {
    projection = null;
  }

  const latestIncomplete = readLatestIncompleteSession(db);
  const activePresetId = resolveExamPresetByName(blueprint.name).id;
  const filteredTopRoi = filterExamRelevantKeypoints(
    getTopRoi(db, 24),
    getNonExamCourseKeys(activePresetId),
  ).slice(0, 3);

  return {
    today,
    examDate: blueprint.examDate,
    daysLeft: daysLeft(today, blueprint.examDate),
    totalQuestions: blueprint.totalQuestions,
    activePresetId,
    topRoi: filteredTopRoi,
    clusters: getWrongClusters(db, 1),
    debt: getWrongDebt(db, now),
    habits: getHabits(db, { asOf: today }),
    projection,
    scenarioLines: buildScenarioLines(projection),
    latestIncomplete,
  };
}
