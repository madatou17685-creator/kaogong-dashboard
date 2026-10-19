/**
 * 套卷指标（T2.8）
 *
 * 硬口径（ADR D24）：
 *   - 「有效套卷」= answer_count / question_count >= 0.9。
 *     阈值必须与分数无关：不能用 score>=40 之类，否则低分卷会被循环排除，
 *     均值会被系统性抬高。
 *   - valid（15）：完整统计（均值、总体标准差、最低、最高、平均百分位）。
 *   - partial（11）：计数 + 清单 + 均值/最低/最高/平均百分位，**仅参考**；
 *     stdDev 返回 null，不参与 valid 均值/标准差。
 *   - all（26）：只给计数与清单，**stats=null**，不提供均值（防止误用 43.05）。
 *   - 标准差用总体标准差：sqrt(Σ(x−mean)² / n)，除以 n，不是 n−1。
 *     15 套实测 3.92；样本标准差会是 4.05。
 *   - 百分位直接用 report 的 paper_rank_pct（0–100），不换算成名次。
 *   - 完成度只看 answer_count/question_count；真题 elapsed_time 多为 0，
 *     不能用它判断是否做完。
 *   - 未完成 224 与弃卷 223 分开：弃卷 = status=0 且 updated_time < now−7d。
 *
 * 本文件只读。
 */
import type { DatabaseSync } from "node:sqlite";

export const VALID_EXAM_THRESHOLD = 0.9;
export const ABANDONED_AFTER_DAYS = 7;

export interface ExamSessionRow {
  exerciseId: number;
  name: string;
  sheetType: number;
  updatedTime: number;
  questionCount: number;
  answerCount: number;
  correctCount: number;
  score: number;
  fullMark: number;
  paperAvgScore: number | null;
  /** score − paperAvgScore；均分缺失时 null */
  scoreDelta: number | null;
  /** 0–100，接口原值 */
  paperRankPct: number | null;
  /** answer_count / question_count */
  completionRate: number;
  isValid: boolean;
}

export interface ExamStats {
  count: number;
  meanScore: number;
  /** valid 用总体标准差；partial 固定 null */
  stdDev: number | null;
  minScore: number;
  maxScore: number;
  avgPercentile: number;
  percentileSource: "paper_rank_pct";
}

export interface ExamGroup {
  count: number;
  /** all 组固定 null；valid/partial 有值 */
  stats: ExamStats | null;
  sessions: ExamSessionRow[];
  note: string;
}

export interface SessionOverview {
  total: number;
  completed: number;
  uncompleted: number;
  abandoned: number;
  completionRate: number;
  uncompletedRate: number;
  abandonmentRate: number;
  abandonedAfterDays: 7;
  /** status=1 AND sheet_type IN (1,2) */
  completedExams: number;
  /** 完成度 >=0.9 的套卷数 */
  validExams: number;
}

export interface ExamSessionSummary {
  threshold: number;
  valid: ExamGroup;
  partial: ExamGroup;
  all: ExamGroup;
  overview: SessionOverview;
}

export interface SessionChapterRow {
  ordinal: number;
  name: string | null;
  nameSource: string;
  questionCount: number;
  correctCount: number;
  accurateScore: number | null;
  elapsedTime: number | null;
}

interface ExamDbRow {
  exercise_id: number;
  name: string;
  sheet_type: number;
  updated_time: number;
  question_count: number;
  answer_count: number;
  correct_count: number;
  score: number;
  full_mark: number;
  paper_avg_score: number | null;
  paper_rank_pct: number | null;
}

function ratio(numerator: number, denominator: number): number {
  return denominator > 0 ? numerator / denominator : 0;
}

/**
 * 有效套卷判定：完成度 >= threshold。
 * 与 score 无关；question_count=0 时 false。
 */
export function isValidExam(
  answerCount: number,
  questionCount: number,
  threshold: number = VALID_EXAM_THRESHOLD,
): boolean {
  if (!Number.isFinite(answerCount) || !Number.isFinite(questionCount)) {
    return false;
  }
  if (questionCount <= 0) return false;
  return answerCount / questionCount >= threshold;
}

/** 总体标准差：sqrt(Σ(x−mean)² / n)，除以 n，不是 n−1 */
export function populationStdDev(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((s, x) => s + x, 0) / values.length;
  const variance =
    values.reduce((s, x) => s + (x - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function mean(values: readonly number[]): number {
  return values.length === 0
    ? 0
    : values.reduce((s, x) => s + x, 0) / values.length;
}

function toRow(r: ExamDbRow): ExamSessionRow {
  const completionRate = ratio(r.answer_count, r.question_count);
  return {
    exerciseId: r.exercise_id,
    name: r.name,
    sheetType: r.sheet_type,
    updatedTime: r.updated_time,
    questionCount: r.question_count,
    answerCount: r.answer_count,
    correctCount: r.correct_count,
    score: r.score,
    fullMark: r.full_mark,
    paperAvgScore: r.paper_avg_score,
    scoreDelta:
      r.paper_avg_score === null ? null : r.score - r.paper_avg_score,
    paperRankPct: r.paper_rank_pct,
    completionRate,
    isValid: isValidExam(r.answer_count, r.question_count),
  };
}

function statsFor(
  rows: readonly ExamSessionRow[],
  withStdDev: boolean,
): ExamStats | null {
  if (rows.length === 0) return null;
  const scores = rows.map((r) => r.score);
  const percentiles = rows
    .map((r) => r.paperRankPct)
    .filter((v): v is number => v !== null);
  return {
    count: rows.length,
    meanScore: mean(scores),
    stdDev: withStdDev ? populationStdDev(scores) : null,
    minScore: Math.min(...scores),
    maxScore: Math.max(...scores),
    avgPercentile: mean(percentiles),
    percentileSource: "paper_rank_pct",
  };
}

const EXAM_SESSION_SQL = `
  SELECT exercise_id, name, sheet_type, updated_time,
         question_count, answer_count, correct_count,
         score, full_mark, paper_avg_score, paper_rank_pct
    FROM sessions
   WHERE status = 1
     AND sheet_type IN (1, 2)
   ORDER BY updated_time DESC
`;

/**
 * 26 套已标记完成真题/模考的分组统计。
 *
 * @param now 用于弃卷判定（now−7d）；verify 可注入固定值
 */
export function getExamSessionSummary(
  db: DatabaseSync,
  now: number = Date.now(),
): ExamSessionSummary {
  const rows = (db.prepare(EXAM_SESSION_SQL).all() as unknown as ExamDbRow[]).map(
    toRow,
  );
  const validRows = rows.filter((r) => r.isValid);
  const partialRows = rows.filter((r) => !r.isValid);

  const overviewRow = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN status = 0 THEN 1 ELSE 0 END) AS uncompleted,
              SUM(CASE WHEN status = 0 AND updated_time < ? THEN 1 ELSE 0 END) AS abandoned
         FROM sessions`,
    )
    .get(now - ABANDONED_AFTER_DAYS * 86_400_000) as unknown as {
    total: number;
    completed: number;
    uncompleted: number;
    abandoned: number;
  };

  const validStats = statsFor(validRows, true);
  const partialStats = statsFor(partialRows, false);

  return {
    threshold: VALID_EXAM_THRESHOLD,
    valid: {
      count: validRows.length,
      stats: validStats,
      sessions: validRows,
      note: "完成度 >= 0.9；用于均值、总体标准差与平均百分位",
    },
    partial: {
      count: partialRows.length,
      stats: partialStats,
      sessions: partialRows,
      note: "完成度 < 0.9；均值仅参考，stdDev=null，不参与 valid 统计",
    },
    all: {
      count: rows.length,
      stats: null,
      sessions: rows,
      note: "26 套已标记完成；不提供均值，避免 43.05 被误用",
    },
    overview: {
      total: overviewRow.total,
      completed: overviewRow.completed,
      uncompleted: overviewRow.uncompleted,
      abandoned: overviewRow.abandoned,
      completionRate: ratio(overviewRow.completed, overviewRow.total),
      uncompletedRate: ratio(overviewRow.uncompleted, overviewRow.total),
      abandonmentRate: ratio(overviewRow.abandoned, overviewRow.total),
      abandonedAfterDays: 7,
      completedExams: rows.length,
      validExams: validRows.length,
    },
  };
}

/** 单套详情（T4.5 可直接复用） */
export function getExamSession(
  db: DatabaseSync,
  exerciseId: number,
): ExamSessionRow | null {
  const row = db
    .prepare(
      `SELECT exercise_id, name, sheet_type, updated_time,
              question_count, answer_count, correct_count,
              score, full_mark, paper_avg_score, paper_rank_pct
         FROM sessions
        WHERE exercise_id = ? AND status = 1 AND sheet_type IN (1, 2)`,
    )
    .get(exerciseId) as unknown as ExamDbRow | undefined;
  return row ? toRow(row) : null;
}

export interface RecentSessionRow {
  exerciseId: number;
  name: string;
  sheetType: number | null;
  status: number | null;
  /** 毫秒时间戳 */
  updatedTime: number;
  score: number;
  correctCount: number;
  questionCount: number;
  answerCount: number;
}

/**
 * 最近 N 场练习/套卷（T4.1 总览「最近 5 场」）。
 *
 * 排序必须是确定性的：updated_time DESC 相同时间再按 exercise_id DESC，
 * 否则同一天多场时顺序随 SQLite 执行计划漂移，验收无法复现。
 *
 * 只做展示选择，不做口径聚合；未完成场次的 question_count 可能为 0，
 * 调用方必须按 status 区分「未完成」而不是显示 0 分。
 */
export function getRecentSessions(
  db: DatabaseSync,
  limit: number = 5,
): RecentSessionRow[] {
  const safeLimit = Math.min(50, Math.max(0, Math.trunc(limit)));
  if (safeLimit === 0) return [];

  const rows = db
    .prepare(
      `SELECT exercise_id, name, sheet_type, status, updated_time,
              score, correct_count, question_count, answer_count
         FROM sessions
        WHERE updated_time IS NOT NULL
        ORDER BY updated_time DESC, exercise_id DESC
        LIMIT ?`,
    )
    .all(safeLimit) as unknown as Array<{
    exercise_id: number;
    name: string;
    sheet_type: number | null;
    status: number | null;
    updated_time: number;
    score: number;
    correct_count: number;
    question_count: number;
    answer_count: number;
  }>;

  return rows.map((r) => ({
    exerciseId: r.exercise_id,
    name: r.name,
    sheetType: r.sheet_type,
    status: r.status,
    updatedTime: r.updated_time,
    score: r.score,
    correctCount: r.correct_count,
    questionCount: r.question_count,
    answerCount: r.answer_count,
  }));
}

/** 单套章节得分（T4.5 章节表） */
export function getSessionChapters(
  db: DatabaseSync,
  exerciseId: number,
): SessionChapterRow[] {
  const rows = db
    .prepare(
      `SELECT ordinal, name, name_source, question_count, correct_count,
              accurate_score, elapsed_time
         FROM session_chapters
        WHERE session_id = ?
        ORDER BY ordinal`,
    )
    .all(exerciseId) as unknown as Array<{
    ordinal: number;
    name: string | null;
    name_source: string;
    question_count: number;
    correct_count: number;
    accurate_score: number | null;
    elapsed_time: number | null;
  }>;
  return rows.map((r) => ({
    ordinal: r.ordinal,
    name: r.name,
    nameSource: r.name_source,
    questionCount: r.question_count,
    correctCount: r.correct_count,
    accurateScore: r.accurate_score,
    elapsedTime: r.elapsed_time,
  }));
}
