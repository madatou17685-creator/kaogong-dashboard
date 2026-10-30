import "server-only";

import type { DatabaseSync } from "node:sqlite";
import {
  getHabits,
  getProjection,
  getRecentSessions,
  getTopRoi,
  getWrongDebt,
  loadActiveBlueprint,
  todayShanghai,
} from "@kg/db";
import type {
  HabitSummary,
  KeypointPriorityRow,
  ProjectionResult,
  RecentSessionRow,
  WrongDebtSummary,
  ActiveBlueprint,
} from "@kg/db";
import type { CachedPlanWeek } from "@/lib/queries/cached-reference";
import type { ScenarioLine, ScenarioSource } from "@/lib/projection-scenario";

const DAY_MS = 86_400_000;

export type PlanWeekStatus = "past" | "current" | "future";

export interface PlanWeekActual {
  /** daily_rollup.sessions，全部练习/套卷 */
  sessions: number;
  /** daily_rollup.completed，全部完成场次 */
  completed: number;
  /** daily_rollup.answered，全部已作答 */
  answered: number;
  correct: number;
  /** 已知耗时秒数；没有一场有耗时则为 null（不是 0） */
  secondsKnown: number | null;
  /** 有记录的天数 */
  recordedDays: number;
  /** 已完成真题/模考（sheet_type 1/2）套数 */
  sets: number;
  /** 已完成真题/模考的卷面题量 */
  setQuestions: number;
}

export interface PlanWeekRow {
  weekNo: number;
  startDate: string;
  endDate: string;
  theme: string;
  targetSets: number;
  targetQuestions: number | null;
  note: string | null;
  actual: PlanWeekActual;
  status: PlanWeekStatus;
  totalDays: number;
  /** 当前周已过的天数（含今天）；非当前周为 0 或 totalDays */
  elapsedDays: number;
  /** 当前周实际套卷 < 目标套卷 */
  behind: boolean;
}

export interface PlanPageData {
  today: string;
  examDate: string | null;
  /** examDate − today；考期为空时 null；已过考期为负数 */
  daysLeft: number | null;
  /** active 蓝图总题量（当前 135） */
  totalQuestions: number;
  weeks: PlanWeekRow[];
  totalTargetSets: number;
  totalActualSets: number;
  topRoi: KeypointPriorityRow[];
  debt: WrongDebtSummary;
  habits: HabitSummary;
  projection: ProjectionResult | null;
  scenarioLines: ScenarioLine[];
  /** 最近一条未完成场次（江苏A 优先，用于「已开卷未作答」提示） */
  latestIncomplete: RecentSessionRow | null;
}

type PlanWeekDbRow = CachedPlanWeek;

interface DailyAggregateRow {
  sessions: number;
  completed: number;
  answered: number;
  correct: number;
  secondsKnown: number | null;
  recordedDays: number;
}

interface SessionSetRow {
  sets: number;
  setQuestions: number;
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

function weekStatus(today: string, start: string, end: string): PlanWeekStatus {
  if (today < start) return "future";
  if (today > end) return "past";
  return "current";
}

function buildScenarioLines(
  projection: ProjectionResult | null,
): ScenarioLine[] {
  if (!projection) return [];

  const keyByModule: Record<string, string> = {
    政治理论: "politics",
    常识判断: "common",
    言语理解与表达: "verbal",
    数字推理: "digital",
    判断推理: "judgment",
    资料分析: "data",
  };

  return projection.lines
    .filter((line) => line.questionCount > 0)
    .map((line) => {
      const isMathResidual = line.module === "数量关系" && line.residual;
      const key = isMathResidual
        ? "math"
        : (keyByModule[line.module] ??
          (line.residual ? `${line.module}-residual` : line.module));
      const label = isMathResidual
        ? "数学运算（数量剩余）"
        : line.module === "判断推理"
          ? "判断推理"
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
 * T4.8 计划页一次性取数。
 *
 * 周实际：
 *   - 作答/完成/耗时来自 daily_rollup（按 date 范围聚合）；
 *   - 套卷数来自 sessions（status=1 且 sheet_type IN (1,2)）。
 * 两者分母不同，页面分开列。
 *
 * target_questions 为 NULL 时页面显示「—」，不拿估算值冒充计划目标。
 */
export function readPlan(
  db: DatabaseSync,
  options: {
    today?: string;
    /** 由 "use cache" 包装注入；测试/脚本不传时仍走 db */
    blueprint?: ActiveBlueprint;
    weeks?: PlanWeekDbRow[];
  } = {},
): PlanPageData {
  const today = options.today ?? todayShanghai();
  const blueprint = options.blueprint ?? loadActiveBlueprint(db);
  const now = Date.parse(`${today}T12:00:00+08:00`);

  const weekRows =
    options.weeks ??
    (db
      .prepare(
        `SELECT week_no, start_date, end_date, theme,
                target_sets, target_questions, note
           FROM plan_weeks
          ORDER BY week_no`,
      )
      .all() as unknown as PlanWeekDbRow[]);

  const dailyStmt = db.prepare(
    `SELECT COALESCE(SUM(sessions), 0) AS sessions,
            COALESCE(SUM(completed), 0) AS completed,
            COALESCE(SUM(answered), 0) AS answered,
            COALESCE(SUM(correct), 0) AS correct,
            SUM(seconds_known) AS secondsKnown,
            COUNT(*) AS recordedDays
       FROM daily_rollup
      WHERE date BETWEEN ? AND ?`,
  );
  const setStmt = db.prepare(
    `SELECT COUNT(*) AS sets,
            COALESCE(SUM(question_count), 0) AS setQuestions
       FROM sessions
      WHERE status = 1
        AND sheet_type IN (1, 2)
        AND date(updated_time / 1000, 'unixepoch', '+8 hours')
            BETWEEN ? AND ?`,
  );

  const weeks: PlanWeekRow[] = weekRows.map((row) => {
    const daily = dailyStmt.get(row.start_date, row.end_date) as unknown as
      | DailyAggregateRow
      | undefined;
    const sets = setStmt.get(row.start_date, row.end_date) as unknown as
      | SessionSetRow
      | undefined;
    const status = weekStatus(today, row.start_date, row.end_date);
    const totalDays = dayDiff(row.start_date, row.end_date) + 1;
    const elapsedDays =
      status === "future"
        ? 0
        : status === "past"
          ? totalDays
          : dayDiff(row.start_date, today) + 1;

    const actual: PlanWeekActual = {
      sessions: Number(daily?.sessions ?? 0),
      completed: Number(daily?.completed ?? 0),
      answered: Number(daily?.answered ?? 0),
      correct: Number(daily?.correct ?? 0),
      secondsKnown:
        daily?.secondsKnown === null || daily?.secondsKnown === undefined
          ? null
          : Number(daily.secondsKnown),
      recordedDays: Number(daily?.recordedDays ?? 0),
      sets: Number(sets?.sets ?? 0),
      setQuestions: Number(sets?.setQuestions ?? 0),
    };

    return {
      weekNo: row.week_no,
      startDate: row.start_date,
      endDate: row.end_date,
      theme: row.theme,
      targetSets: row.target_sets,
      targetQuestions: row.target_questions,
      note: row.note,
      actual,
      status,
      totalDays,
      elapsedDays,
      behind: status === "current" && actual.sets < row.target_sets,
    };
  });

  let projection: ProjectionResult | null = null;
  try {
    projection = getProjection(db);
  } catch {
    projection = null;
  }

  const recent = getRecentSessions(db, 10);
  const jiangsuIncomplete = db
    .prepare(
      `SELECT exercise_id, name, sheet_type, status, updated_time,
              score, correct_count, question_count, answer_count
         FROM sessions
        WHERE status = 0
          AND name LIKE '%江苏%'
          AND updated_time IS NOT NULL
        ORDER BY updated_time DESC, exercise_id DESC
        LIMIT 1`,
    )
    .get() as unknown as
    | {
        exercise_id: number;
        name: string;
        sheet_type: number | null;
        status: number | null;
        updated_time: number;
        score: number;
        correct_count: number;
        question_count: number;
        answer_count: number;
      }
    | undefined;
  const latestIncomplete: RecentSessionRow | null = jiangsuIncomplete
    ? {
        exerciseId: jiangsuIncomplete.exercise_id,
        name: jiangsuIncomplete.name,
        sheetType: jiangsuIncomplete.sheet_type,
        status: jiangsuIncomplete.status,
        updatedTime: jiangsuIncomplete.updated_time,
        score: jiangsuIncomplete.score,
        correctCount: jiangsuIncomplete.correct_count,
        questionCount: jiangsuIncomplete.question_count,
        answerCount: jiangsuIncomplete.answer_count,
      }
    : (recent.find((session) => session.status === 0) ?? null);

  return {
    today,
    examDate: blueprint.examDate,
    daysLeft: daysLeft(today, blueprint.examDate),
    totalQuestions: blueprint.totalQuestions,
    weeks,
    totalTargetSets: weeks.reduce((sum, week) => sum + week.targetSets, 0),
    totalActualSets: weeks.reduce((sum, week) => sum + week.actual.sets, 0),
    topRoi: getTopRoi(db, 3),
    debt: getWrongDebt(db, now),
    habits: getHabits(db, { asOf: today }),
    projection,
    scenarioLines: buildScenarioLines(projection),
    latestIncomplete,
  };
}
