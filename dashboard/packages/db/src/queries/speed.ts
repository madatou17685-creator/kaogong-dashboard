/**
 * 速度指标（T2.5）
 *
 * 口径（用户 2026-10-19 确认）：
 *
 *   1. 模块级**只能给均值**，不能给中位数/P90：
 *      answers 表没有 module/keypoint_id，session_keypoints 只有模块级聚合，
 *      没有「题 → 模块」映射。模块秒/题 = Σ keypoint.time_sec / Σ keypoint.question_count，
 *      分母是**卷面题量**，不是已答。
 *   2. 中位数/P90 只输出**整体**与**单场**两个层级；整体用 answers.time_sec > 0
 *      （948 条），单场按 session 分组。
 *   3. 窗口：
 *        last60 = 最近 60 场练习（默认，与任务书 §1.5 一致）
 *        all    = 全部 125 场练习
 *      练习定义：status=1 AND sheet_type IN (3,151,253,3122)。
 *   4. 速度分母必须写全名：
 *        - sessionAnswerCount：sessions.answer_count 之和（all125=983）
 *        - recordsWithTimeField：answers.time_sec IS NOT NULL 的条数（all125=988，
 *          其中 40 条 time_sec=0，所以不能叫 timedRecords）
 *        - positiveTimeRecords：answers.time_sec > 0 的条数（all125=948）
 *      用户给的 83.8 = 82806/988（recordsWithTimeField）；
 *      secondsPerSessionAnswered = 82806/983 = 84.2；
 *      secondsPerPositiveRecord = 82806/948 = 87.3。
 *      三者禁止混用。
 *   5. 40 条 time_sec=0 与 5 条 answer_status=10 但有耗时的行，是
 *      sessionAnswerCount 983 与 recordsWithTimeField 988 差异的来源；
 *      其中 5 条分布在 4 场 choice='' 的异常场次（T1.5 明细）。
 *
 * 本文件只读。
 */
import type { DatabaseSync } from "node:sqlite";
import { REPORT_MODULE_ORDER } from "./coverage.ts";

export type SpeedWindow = "last60" | "all";

export interface ModuleSpeedRow {
  module: string;
  sessions: number;
  paperQuestions: number;
  correct: number;
  seconds: number;
  /** 均值：seconds / paperQuestions；模块级没有中位数/P90 */
  secondsPerPaperQuestion: number | null;
  /** 卷面得分率：correct / paperQuestions */
  paperScoreRate: number | null;
}

export interface SessionSpeedRow {
  exerciseId: number;
  name: string;
  updatedTime: number;
  paperQuestions: number;
  /** sessions.answer_count（DB 的已答） */
  answered: number;
  /** answers.time_sec IS NOT NULL 的条数（含 time=0） */
  recordsWithTimeField: number;
  /** answers.time_sec > 0 的条数 */
  positiveTimeRecords: number;
  seconds: number;
  medianSec: number | null;
  p90Sec: number | null;
}

export interface SlowestAnswerRow {
  questionId: number;
  timeSec: number;
  correct: number | null;
  sessionId: number;
  sessionName: string;
  sheetType: number | null;
}

/**
 * 慢题 Top-N（T4.6）。
 *
 * 只取 answers.time_sec > 0：真题/模考 time 恒为 0（D7），自然被排除；
 * NULL（未作答）也不进入。排序 time_sec DESC，再以 session_id/question_id
 * 兜底，保证同一份数据两次查询顺序一致。
 */
export function getSlowestAnswers(
  db: DatabaseSync,
  limit: number = 10,
): SlowestAnswerRow[] {
  const safeLimit = Math.min(100, Math.max(0, Math.trunc(limit)));
  if (safeLimit === 0) return [];

  return db
    .prepare(
      `SELECT a.question_id AS questionId,
              a.time_sec    AS timeSec,
              a.correct     AS correct,
              a.session_id  AS sessionId,
              s.name        AS sessionName,
              s.sheet_type  AS sheetType
         FROM answers a
         JOIN sessions s ON s.exercise_id = a.session_id
        WHERE a.time_sec > 0
        ORDER BY a.time_sec DESC, a.session_id DESC, a.question_id DESC
        LIMIT ?`,
    )
    .all(safeLimit) as unknown as SlowestAnswerRow[];
}

/**
 * 慢题条数（time_sec > 120），与 getSpeedSummary 同一练习窗口。
 *
 * 分母用 getSpeedSummary().overall.positiveTimeRecords；
 * 页面显示「慢题占比」。last60 取最近 60 场练习，all 取 125 场。
 */
export function getSlowAnswerCount(
  db: DatabaseSync,
  window: SpeedWindow = "all",
): number {
  const limit = window === "last60" ? "LIMIT 60" : "";
  const row = db
    .prepare(
      `WITH target AS (
         SELECT exercise_id
           FROM sessions
          WHERE status = 1
            AND sheet_type IN (${PRACTICE_TYPES})
          ORDER BY updated_time DESC, exercise_id DESC ${limit}
       )
       SELECT COUNT(*) AS count
         FROM answers
        WHERE session_id IN (SELECT exercise_id FROM target)
          AND time_sec > 120`,
    )
    .get() as unknown as { count: number };
  return row.count;
}

export interface SpeedSummary {
  window: SpeedWindow;
  sessionCount: number;
  overall: {
    paperQuestions: number;
    sessionAnswerCount: number;
    recordsWithTimeField: number;
    positiveTimeRecords: number;
    seconds: number;
    secondsPerPaperQuestion: number | null;
    /** 分母 sessions.answer_count（all125=983 → 84.2） */
    secondsPerSessionAnswered: number | null;
    /** 分母 time_sec > 0（all125=948 → 87.3） */
    secondsPerPositiveRecord: number | null;
    medianSec: number | null;
    p90Sec: number | null;
  };
  modules: ModuleSpeedRow[];
  sessions: SessionSpeedRow[];
  /** 模块级中位数不可用的显式标记（M2-24 断言） */
  moduleMedianAvailable: false;
  moduleMedianNote: string;
}

interface SessionRow {
  exercise_id: number;
  name: string;
  updated_time: number;
  question_count: number;
  answer_count: number;
  correct_count: number;
  elapsed_time: number;
}

interface ModuleAggRow {
  module: string;
  sessions: number;
  q: number;
  c: number;
  t: number;
}

interface AnswerRow {
  session_id: number;
  time_sec: number | null;
}

const PRACTICE_TYPES = "3,151,253,3122";

/** 线性插值百分位；空数组返回 null */
export function percentile(
  values: readonly number[],
  p: number,
): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const a = sorted[lo];
  const b = sorted[hi];
  if (a === undefined || b === undefined) return null;
  if (lo === hi) return a;
  return a + (b - a) * (idx - lo);
}

export function median(values: readonly number[]): number | null {
  return percentile(values, 0.5);
}

export function p90(values: readonly number[]): number | null {
  return percentile(values, 0.9);
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator > 0 ? numerator / denominator : null;
}

function placeholders(n: number): string {
  return new Array(n).fill("?").join(",");
}

function targetSessions(db: DatabaseSync, window: SpeedWindow): SessionRow[] {
  const limit = window === "last60" ? " LIMIT 60" : "";
  return db
    .prepare(
      `SELECT exercise_id, name, updated_time, question_count,
              answer_count, correct_count, elapsed_time
         FROM sessions
        WHERE status = 1
          AND sheet_type IN (${PRACTICE_TYPES})
        ORDER BY updated_time DESC, exercise_id DESC${limit}`,
    )
    .all() as unknown as SessionRow[];
}

function moduleAggregates(
  db: DatabaseSync,
  ids: readonly number[],
): ModuleAggRow[] {
  if (ids.length === 0) return [];
  return db
    .prepare(
      `SELECT k.name AS module,
              COUNT(DISTINCT k.session_id) AS sessions,
              COALESCE(SUM(k.question_count), 0) AS q,
              COALESCE(SUM(k.correct_count), 0) AS c,
              COALESCE(SUM(k.time_sec), 0) AS t
         FROM session_keypoints k
        WHERE k.depth = 0
          AND k.session_id IN (${placeholders(ids.length)})
        GROUP BY k.name`,
    )
    .all(...ids) as unknown as ModuleAggRow[];
}

function answerRows(
  db: DatabaseSync,
  ids: readonly number[],
): AnswerRow[] {
  if (ids.length === 0) return [];
  return db
    .prepare(
      `SELECT session_id, time_sec
         FROM answers
        WHERE session_id IN (${placeholders(ids.length)})
        ORDER BY session_id, time_sec`,
    )
    .all(...ids) as unknown as AnswerRow[];
}

/**
 * 速度汇总。
 *
 * @param window last60（默认）或 all
 */
export function getSpeedSummary(
  db: DatabaseSync,
  window: SpeedWindow = "last60",
): SpeedSummary {
  const sessions = targetSessions(db, window);
  const ids = sessions.map((s) => s.exercise_id);

  const moduleRows = moduleAggregates(db, ids);
  const moduleByName = new Map(moduleRows.map((r) => [r.module, r]));
  const modules: ModuleSpeedRow[] = REPORT_MODULE_ORDER.map((name) => {
    const r = moduleByName.get(name);
    const q = r?.q ?? 0;
    const t = r?.t ?? 0;
    return {
      module: name,
      sessions: r?.sessions ?? 0,
      paperQuestions: q,
      correct: r?.c ?? 0,
      seconds: t,
      secondsPerPaperQuestion: ratio(t, q),
      paperScoreRate: ratio(r?.c ?? 0, q),
    };
  });

  const answers = answerRows(db, ids);
  const timesBySession = new Map<number, number[]>();
  const timedBySession = new Map<number, number>();
  const positiveTimes: number[] = [];

  for (const a of answers) {
    if (a.time_sec === null) continue;
    if (a.time_sec > 0) {
      const list = timesBySession.get(a.session_id) ?? [];
      list.push(a.time_sec);
      timesBySession.set(a.session_id, list);
      positiveTimes.push(a.time_sec);
    }
    timedBySession.set(
      a.session_id,
      (timedBySession.get(a.session_id) ?? 0) + 1,
    );
  }

  const sessionRows: SessionSpeedRow[] = sessions.map((s) => {
    const times = timesBySession.get(s.exercise_id) ?? [];
    return {
      exerciseId: s.exercise_id,
      name: s.name,
      updatedTime: s.updated_time,
      paperQuestions: s.question_count,
      answered: s.answer_count,
      recordsWithTimeField: timedBySession.get(s.exercise_id) ?? 0,
      positiveTimeRecords: times.length,
      seconds: s.elapsed_time,
      medianSec: median(times),
      p90Sec: p90(times),
    };
  });

  const paperQuestions = sessions.reduce((sum, s) => sum + s.question_count, 0);
  const sessionAnswerCount = sessions.reduce((sum, s) => sum + s.answer_count, 0);
  const recordsWithTimeField = sessionRows.reduce(
    (sum, s) => sum + s.recordsWithTimeField,
    0,
  );
  const positiveTimeRecords = positiveTimes.length;
  const seconds = sessions.reduce((sum, s) => sum + s.elapsed_time, 0);

  return {
    window,
    sessionCount: sessions.length,
    overall: {
      paperQuestions,
      sessionAnswerCount,
      recordsWithTimeField,
      positiveTimeRecords,
      seconds,
      secondsPerPaperQuestion: ratio(seconds, paperQuestions),
      secondsPerSessionAnswered: ratio(seconds, sessionAnswerCount),
      secondsPerPositiveRecord: ratio(seconds, positiveTimeRecords),
      medianSec: median(positiveTimes),
      p90Sec: p90(positiveTimes),
    },
    modules,
    sessions: sessionRows,
    moduleMedianAvailable: false,
    moduleMedianNote:
      "模块级中位数/P90 不可算：answers 无 module/keypoint_id，session_keypoints 只有模块级聚合；模块级只提供均值（秒/卷面题）",
  };
}
