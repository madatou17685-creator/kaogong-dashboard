import "server-only";

import type { DatabaseSync } from "node:sqlite";
import {
  buildDailyWindow,
  getCoverageTotals,
  getDailyRollup,
  getHabits,
  getLatestSnapshot,
  getModuleSpeedBudgetSec,
  getProjection,
  getRecentSessions,
  getSpeedSummary,
  getTopRoi,
  getWrongDebt,
  loadActiveBlueprint,
  resolveExamPresetByName,
  todayShanghai,
} from "@kg/db";
import type {
  CoverageTotals,
  DailyPoint,
  ExamPresetId,
  HabitSummary,
  KeypointPriorityRow,
  ProjectionResult,
  RecentSessionRow,
  WrongDebtSummary,
} from "@kg/db";
import { readTopbarMeta } from "./meta";
import { readLatestIncompleteSession } from "./incomplete-session";
import {
  filterExamRelevantKeypoints,
  getNonExamCourseKeys,
} from "@/lib/exam-course-filter";
import type { SyncRunSummary } from "@/lib/sync-types";

/** 总览「近 30 天」图的固定窗口长度 */
export const OVERVIEW_WINDOW_DAYS = 30;

export interface OverviewData {
  snapshot: {
    forecastScore: number | null;
    quizName: string | null;
    capturedAt: number;
    answerCount: number | null;
    correctCount: number | null;
    exerciseCount: number | null;
  } | null;
  projection: ProjectionResult | null;
  coverage: CoverageTotals | null;
  habits: HabitSummary;
  /** 最近作答日；没有作答时为 null */
  lastAnsweredDate: string | null;
  /** 今天（Asia/Shanghai） */
  today: string;
  /** today − lastAnsweredDate；无作答为 null */
  daysSinceLastAnswered: number | null;
  /** 本周（周一起）题量 */
  weekAnswered: number;
  /** 全部有作答的日期数（56 口径） */
  answeredDays: number;
  debt: WrongDebtSummary;
  window: {
    start: string;
    end: string;
    points: DailyPoint[];
    answered: number;
    accuracy: number | null;
  } | null;
  topRoi: KeypointPriorityRow[];
  /** 今日建议候选池（含更多条以便按考情预设过滤非本考区考点） */
  actionTopRoi: KeypointPriorityRow[];
  /** 当前蓝图匹配的考情预设 ID */
  activePresetId: ExamPresetId | null;
  /** Top1 缺失时总览「今天先做」的回退场次 */
  latestIncomplete: RecentSessionRow | null;
  recentSessions: RecentSessionRow[];
  /** 最新报告快照时间（页脚） */
  reportSnapshotAt: number | null;
  /** daily_rollup 最近一次重算时间（页脚，与数据新鲜度无关） */
  rollupAt: number | null;
  /** 最后一次成功的数据写入；T5.1 横幅判断新鲜度用 */
  dataAsOf: number | null;
  /** 最近一次数据同步（不含 rollup）；T5.1 横幅判断失败用 */
  lastRun: SyncRunSummary | null;
  /** 蓝图考期与倒计时（天） */
  examDate: string | null;
  daysLeft: number | null;
  /** 资料分析近 60 场实测秒/题与考场预算之比 */
  dataAnalysisPaceRatio: number | null;
}

function dayDiff(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

function weekStartOf(date: string): string {
  const ms = Date.parse(`${date}T00:00:00Z`);
  const dow = new Date(ms).getUTCDay();
  return new Date(ms - ((dow + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
}

/**
 * 总览页一次性取数。
 *
 * 为什么一次全取：6 张 KPI + 一张图 + 两个列表都在同一屏，分开写会
 * 重复打开同一批查询（getCoverageTree 本身要读 305 行）。
 *
 * @param asOf 可注入，verify 固定 2026-10-19 才能复现「182 天」
 */
export function readOverview(
  db: DatabaseSync,
  asOf: string = todayShanghai(),
): OverviewData {
  const snapshot = getLatestSnapshot(db);
  const coverage = getCoverageTotals(db);
  const habits = getHabits(db, { asOf });
  const debt = getWrongDebt(db);
  const meta = readTopbarMeta(db);

  // 蓝图缺失时 getProjection 会抛错；总览不应该因此整页 500。
  let projection: ProjectionResult | null = null;
  let examDate: string | null = null;
  let daysLeft: number | null = null;
  let presetName: string | null = null;
  try {
    const bp = loadActiveBlueprint(db);
    examDate = bp.examDate;
    presetName = bp.name;
    daysLeft = examDate === null ? null : dayDiff(asOf, examDate);
    projection = getProjection(db);
  } catch {
    projection = null;
  }

  let dataAnalysisPaceRatio: number | null = null;
  let activePresetId: ExamPresetId | null = null;
  try {
    const preset = resolveExamPresetByName(presetName);
    activePresetId = preset.id;
    const speed = getSpeedSummary(db, "last60");
    const da = speed.modules.find((m) => m.module === "资料分析");
    const budget = getModuleSpeedBudgetSec("资料分析", preset);
    if (da?.secondsPerPaperQuestion != null && budget > 0) {
      dataAnalysisPaceRatio = da.secondsPerPaperQuestion / budget;
    }
  } catch {
    dataAnalysisPaceRatio = null;
  }

  const daily = getDailyRollup(db);
  const window = buildDailyWindow(daily, OVERVIEW_WINDOW_DAYS);

  const todayWeek = weekStartOf(asOf);
  const weekAnswered = daily
    .filter((row) => row.date >= todayWeek && row.date <= asOf)
    .reduce((sum, row) => sum + row.answered, 0);

  const lastAnsweredDate = habits.streak.lastAnsweredDate;
  const nonExamCourseKeys = getNonExamCourseKeys(activePresetId);
  const filteredRoiPool = filterExamRelevantKeypoints(
    getTopRoi(db, 24),
    nonExamCourseKeys,
  );

  return {
    snapshot: snapshot
      ? {
          forecastScore: snapshot.forecast_score,
          quizName: snapshot.quiz_name,
          capturedAt: snapshot.captured_at,
          answerCount: snapshot.answer_count,
          correctCount: snapshot.correct_count,
          exerciseCount: snapshot.exercise_count,
        }
      : null,
    projection,
    coverage,
    habits,
    lastAnsweredDate,
    today: asOf,
    daysSinceLastAnswered:
      lastAnsweredDate === null ? null : dayDiff(lastAnsweredDate, asOf),
    weekAnswered,
    answeredDays: habits.activeDays.answered,
    debt,
    window:
      window === null
        ? null
        : {
            start: window.start,
            end: window.end,
            points: window.points,
            answered: window.summary.answered,
            accuracy: window.summary.accuracy,
          },
    topRoi: filteredRoiPool.slice(0, 5),
    actionTopRoi: filteredRoiPool.slice(0, 15),
    activePresetId,
    latestIncomplete: readLatestIncompleteSession(db),
    recentSessions: getRecentSessions(db, 5),
    reportSnapshotAt: meta.reportSnapshotAt,
    rollupAt: meta.rollupAt,
    dataAsOf: meta.dataAsOf,
    lastRun: meta.lastRun,
    examDate,
    daysLeft,
    dataAnalysisPaceRatio,
  };
}
