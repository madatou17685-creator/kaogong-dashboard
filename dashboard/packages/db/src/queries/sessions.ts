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
  /** paper_rank_pct 有值的行才算；一条都没有时为 null（不是 0） */
  avgPercentile: number | null;
  /** 参与 avgPercentile 的行数；与 count 的差 = 缺 paper_rank_pct 的场次 */
  percentileN: number;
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
    // 无百分位数据时返回 null；用 0 会把「缺数据」伪装成「第 0 百分位」
    avgPercentile: percentiles.length === 0 ? null : mean(percentiles),
    percentileN: percentiles.length,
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
    completed: number | null;
    uncompleted: number | null;
    abandoned: number | null;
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
      // SUM 在空表返回 NULL；计数器归一化为 0，与 total 的口径一致
      total: Number(overviewRow.total ?? 0),
      completed: Number(overviewRow.completed ?? 0),
      uncompleted: Number(overviewRow.uncompleted ?? 0),
      abandoned: Number(overviewRow.abandoned ?? 0),
      completionRate: ratio(
        Number(overviewRow.completed ?? 0),
        Number(overviewRow.total ?? 0),
      ),
      uncompletedRate: ratio(
        Number(overviewRow.uncompleted ?? 0),
        Number(overviewRow.total ?? 0),
      ),
      abandonmentRate: ratio(
        Number(overviewRow.abandoned ?? 0),
        Number(overviewRow.total ?? 0),
      ),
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

/** 单场逐题作答（T4.5 逐题网格） */
export interface SessionAnswerRow {
  questionId: number;
  /** 练习场有 0 起序号；真题/模考全为 NULL */
  questionIndex: number | null;
  /** 1=对 0=错；NULL 防御性保留 */
  correct: number | null;
  /** 1=答对 -1=答错 10=未作答 */
  answerStatus: number | null;
  /** 秒；真题恒 0 */
  timeSec: number | null;
}

export function getSessionAnswers(
  db: DatabaseSync,
  exerciseId: number,
): SessionAnswerRow[] {
  const rows = db
    .prepare(
      `SELECT question_id, question_index, correct, answer_status, time_sec
         FROM answers
        WHERE session_id = ?
        ORDER BY question_id`,
    )
    .all(exerciseId) as unknown as Array<{
    question_id: number;
    question_index: number | null;
    correct: number | null;
    answer_status: number | null;
    time_sec: number | null;
  }>;
  return rows.map((r) => ({
    questionId: r.question_id,
    questionIndex: r.question_index,
    correct: r.correct,
    answerStatus: r.answer_status,
    timeSec: r.time_sec,
  }));
}

/** 套卷列表视图（T4.5） */
export const SESSION_VIEWS = ["all", "exams", "incomplete"] as const;
export type SessionView = (typeof SESSION_VIEWS)[number];
export const DEFAULT_SESSION_VIEW: SessionView = "all";

export const SESSION_SORT_KEYS = ["updated", "score", "completion"] as const;
export type SessionSortKey = (typeof SESSION_SORT_KEYS)[number];
export const DEFAULT_SESSION_SORT: SessionSortKey = "updated";
export const DEFAULT_SESSION_DIR: SessionSortDir = "desc";
export const SESSION_PAGE_SIZE = 20;

export type SessionSortDir = "asc" | "desc";

export interface SessionListParams {
  view: SessionView;
  sort: SessionSortKey;
  dir: SessionSortDir;
  page: number;
  pageSize: number;
  /** true = 任一参数非法，已回退默认 */
  fallback: boolean;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseSessionListParams(raw: {
  view?: string | string[];
  sort?: string | string[];
  dir?: string | string[];
  page?: string | string[];
}): SessionListParams {
  let fallback = false;

  const rawView = firstParam(raw.view);
  const view: SessionView = SESSION_VIEWS.some((item) => item === rawView)
    ? (rawView as SessionView)
    : DEFAULT_SESSION_VIEW;
  if (rawView !== undefined && view !== rawView) fallback = true;

  const rawSort = firstParam(raw.sort);
  const sort: SessionSortKey = SESSION_SORT_KEYS.some(
    (item) => item === rawSort,
  )
    ? (rawSort as SessionSortKey)
    : DEFAULT_SESSION_SORT;
  if (rawSort !== undefined && sort !== rawSort) fallback = true;

  const rawDir = firstParam(raw.dir);
  const dir: SessionSortDir =
    rawDir === "asc" || rawDir === "desc" ? rawDir : DEFAULT_SESSION_DIR;
  if (rawDir !== undefined && dir !== rawDir) fallback = true;

  const rawPage = firstParam(raw.page);
  const parsedPage =
    rawPage !== undefined && /^\d+$/.test(rawPage) ? Number(rawPage) : 1;
  if (rawPage !== undefined && !/^\d+$/.test(rawPage)) fallback = true;

  return {
    view,
    sort,
    dir,
    page: Math.max(1, parsedPage),
    pageSize: SESSION_PAGE_SIZE,
    fallback,
  };
}

export interface SessionListRow {
  exerciseId: number;
  name: string;
  sheetType: number | null;
  status: number | null;
  updatedTime: number;
  questionCount: number;
  answerCount: number;
  correctCount: number;
  score: number;
  fullMark: number;
  paperRankPct: number | null;
  /** answer_count / question_count；q=0 时为 0 */
  completionRate: number;
  /** 完成度 >= 0.9（只对真题/模考有展示意义） */
  isValid: boolean;
  /** status=0 且 updated_time < now−7d */
  isAbandoned: boolean;
}

export interface SessionDetailRow extends SessionListRow {
  paperAvgScore: number | null;
  difficulty: number | null;
  /** 秒；真题/模考恒 0（无逐题耗时） */
  elapsedTime: number;
}

export interface SessionListResult {
  rows: SessionListRow[];
  total: number;
  page: number;
  totalPages: number;
}

const SESSION_SORT_SQL: Record<SessionSortKey, string> = {
  updated: "updated_time",
  // score 列混了两种量纲：真题 0–100，练习 score 恒为 0（页面显示 correct/question）。
  // 排序必须归一化，否则 73.3/100 会排在 10/10 前面。
  score: `(CASE
    WHEN status != 1 THEN -1
    WHEN full_mark > 0 THEN score * 1.0 / full_mark
    WHEN question_count > 0 THEN CAST(correct_count AS REAL) / question_count
    ELSE 0 END)`,
  completion:
    "(CASE WHEN question_count > 0 THEN CAST(answer_count AS REAL) / question_count ELSE 0 END)",
};

interface SessionListDbRow {
  exercise_id: number;
  name: string;
  sheet_type: number | null;
  status: number | null;
  updated_time: number;
  question_count: number;
  answer_count: number;
  correct_count: number;
  score: number;
  full_mark: number;
  paper_rank_pct: number | null;
  abandoned: number;
}

interface SessionDetailDbRow extends SessionListDbRow {
  paper_avg_score: number | null;
  difficulty: number | null;
  elapsed_time: number;
}

function mapSessionRow(row: SessionListDbRow): SessionListRow {
  return {
    exerciseId: row.exercise_id,
    name: row.name,
    sheetType: row.sheet_type,
    status: row.status,
    updatedTime: row.updated_time,
    questionCount: row.question_count,
    answerCount: row.answer_count,
    correctCount: row.correct_count,
    score: row.score,
    fullMark: row.full_mark,
    paperRankPct: row.paper_rank_pct,
    completionRate: ratio(row.answer_count, row.question_count),
    isValid: isValidExam(row.answer_count, row.question_count),
    isAbandoned: row.abandoned === 1,
  };
}

/**
 * 套卷列表（T4.5）。
 *
 * 视图：
 *   all        → 375 场全部记录
 *   exams      → status=1 且 sheet_type IN (1,2)，26 套
 *   incomplete → status=0，224 场（其中 updated_time < now−7d 标弃卷）
 *
 * 排序只允许 updated / score / completion（白名单拼进 SQL）；
 * 方向只允许 asc / desc；分页在 count 之后 clamp，避免 page=999 返回空表。
 * 排序始终以 exercise_id DESC 兜底，保证同一 URL 结果确定。
 *
 * @param now 弃卷判定基准；verify / 单测可注入固定值
 */
export function listSessions(
  db: DatabaseSync,
  params: SessionListParams,
  now: number = Date.now(),
): SessionListResult {
  const where =
    params.view === "exams"
      ? "status = 1 AND sheet_type IN (1, 2)"
      : params.view === "incomplete"
        ? "status = 0"
        : "1 = 1";

  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM sessions WHERE ${where}`)
    .get() as unknown as { total: number };

  const total = countRow.total;
  const totalPages = Math.max(1, Math.ceil(total / params.pageSize));
  const page = Math.min(Math.max(1, params.page), totalPages);
  const offset = (page - 1) * params.pageSize;
  const cutoff = now - ABANDONED_AFTER_DAYS * 86_400_000;

  const direction = params.dir === "asc" ? "ASC" : "DESC";
  const orderBy = `${SESSION_SORT_SQL[params.sort]} ${direction}, exercise_id DESC`;

  const rows = db
    .prepare(
      `SELECT exercise_id, name, sheet_type, status, updated_time,
              question_count, answer_count, correct_count, score, full_mark,
              paper_rank_pct,
              CASE WHEN status = 0 AND updated_time < ? THEN 1 ELSE 0 END AS abandoned
         FROM sessions
        WHERE ${where}
        ORDER BY ${orderBy}
        LIMIT ? OFFSET ?`,
    )
    .all(cutoff, params.pageSize, offset) as unknown as SessionListDbRow[];

  return {
    rows: rows.map(mapSessionRow),
    total,
    page,
    totalPages,
  };
}

/**
 * 单场详情（T4.5）。
 *
 * 与 getExamSession 的区别：**不限制 status / sheet_type**。
 * 列表 375 条全部可点，其中 224 条 status=0；若详情只查已完成真题，
 * 这些链接会全部 404。未完成场次也可以看头部与「暂无明细」空态。
 *
 * @param now 弃卷判定基准；默认当前时间
 */
export function getSessionById(
  db: DatabaseSync,
  exerciseId: number,
  now: number = Date.now(),
): SessionDetailRow | null {
  const cutoff = now - ABANDONED_AFTER_DAYS * 86_400_000;
  const row = db
    .prepare(
      `SELECT exercise_id, name, sheet_type, status, updated_time,
              question_count, answer_count, correct_count, score, full_mark,
              paper_rank_pct, paper_avg_score, difficulty, elapsed_time,
              CASE WHEN status = 0 AND updated_time < ? THEN 1 ELSE 0 END AS abandoned
         FROM sessions
        WHERE exercise_id = ?`,
    )
    .get(cutoff, exerciseId) as unknown as SessionDetailDbRow | undefined;

  if (!row) return null;
  return {
    ...mapSessionRow(row),
    paperAvgScore: row.paper_avg_score,
    difficulty: row.difficulty,
    elapsedTime: row.elapsed_time,
  };
}
