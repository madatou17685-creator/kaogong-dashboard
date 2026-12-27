/**
 * 题库刷题（/qbank）持久化仓库（learning.db Schema v11）
 *
 * - 复用 question_states / question_attempts / user_notes / user_annotations（命名空间 qbank:<bankKey>）；
 * - 新增 qbank_sessions 表记录整套模考断点续做、各篇耗时、历史多次模考战绩。
 */
import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "./db.ts";
import { hasTable } from "./learning-common.ts";
import type { QuestionAttemptScheduleResult } from "./learning-types.ts";
import { recordQuestionAttempt } from "./learning-writes.ts";

export type QbankSessionMode =
  | "mock"
  | "material"
  | "topic"
  | "pitfall"
  | "review";

export type QbankSessionStatus = "in_progress" | "completed" | "abandoned";

export interface QbankSessionRecord {
  id: string;
  bankKey: string;
  setNo: number;
  mode: QbankSessionMode;
  status: QbankSessionStatus;
  materialNo: number | null;
  timeLimitSec: number | null;
  elapsedSec: number;
  currentIndex: number;
  answers: Record<string, string>;
  excluded: Record<string, string[]>;
  materialDurationsSec: Record<string, number>;
  questionDurationsMs: Record<string, number>;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  startedAt: number;
  updatedAt: number;
  completedAt: number | null;
}

export interface QbankSetProgressStats {
  setNo: number;
  answeredQuestions: number;
  firstAttemptSamples: number;
  firstAttemptCorrect: number;
  latestCorrect: number;
  completedMockCount: number;
  bestMockCorrect: number | null;
  latestMockCorrect: number | null;
  latestMockElapsedSec: number | null;
  latestMockAt: number | null;
  activeMockSession: QbankSessionRecord | null;
}

export interface QbankBankStats {
  bankKey: string;
  courseKey: string;
  totalAnswered: number;
  firstAttemptSamples: number;
  firstAttemptCorrect: number;
  latestCorrect: number;
  dueReviews: number;
  scheduledReviews: number;
  leechCount: number;
  wrongCount: number;
  favoritesCount: number;
  completedMockSessions: number;
  bySet: Record<number, QbankSetProgressStats>;
  recentSessions: QbankSessionRecord[];
}

interface RawSessionRow {
  id: string;
  bank_key: string;
  set_no: number;
  mode: QbankSessionMode;
  status: QbankSessionStatus;
  material_no: number | null;
  time_limit_sec: number | null;
  elapsed_sec: number;
  current_index: number;
  answers_json: string;
  excluded_json: string;
  material_durations_json: string;
  question_durations_json: string;
  total_questions: number;
  answered_count: number;
  correct_count: number;
  started_at: number;
  updated_at: number;
  completed_at: number | null;
}

function safeParseRecord<T>(raw: string | null | undefined): Record<string, T> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, T>;
    }
    return {};
  } catch {
    return {};
  }
}

function mapSessionRow(row: RawSessionRow): QbankSessionRecord {
  return {
    id: row.id,
    bankKey: row.bank_key,
    setNo: row.set_no,
    mode: row.mode,
    status: row.status,
    materialNo: row.material_no,
    timeLimitSec: row.time_limit_sec,
    elapsedSec: row.elapsed_sec,
    currentIndex: row.current_index,
    answers: safeParseRecord<string>(row.answers_json),
    excluded: safeParseRecord<string[]>(row.excluded_json),
    materialDurationsSec: safeParseRecord<number>(row.material_durations_json),
    questionDurationsMs: safeParseRecord<number>(row.question_durations_json),
    totalQuestions: row.total_questions,
    answeredCount: row.answered_count,
    correctCount: row.correct_count,
    startedAt: row.started_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
  };
}

function countNonEmptyAnswers(answers: Record<string, string>): number {
  let count = 0;
  for (const val of Object.values(answers)) {
    if (typeof val === "string" && val.length > 0 && val !== "__GIVE_UP__") {
      count += 1;
    }
  }
  return count;
}

export function getQbankSessionById(
  db: DatabaseSync,
  sessionId: string,
): QbankSessionRecord | null {
  if (!hasTable(db, "qbank_sessions")) return null;
  const row = db
    .prepare(`SELECT * FROM qbank_sessions WHERE id = ?`)
    .get(sessionId) as RawSessionRow | undefined;
  return row ? mapSessionRow(row) : null;
}

export function getActiveQbankSession(
  db: DatabaseSync,
  options: {
    bankKey: string;
    setNo: number;
    mode: QbankSessionMode;
    materialNo?: number | null;
  },
): QbankSessionRecord | null {
  if (!hasTable(db, "qbank_sessions")) return null;
  const row =
    options.materialNo !== undefined && options.materialNo !== null
      ? (db
          .prepare(
            `SELECT * FROM qbank_sessions
             WHERE bank_key = ? AND set_no = ? AND mode = ? AND material_no = ? AND status = 'in_progress'
             ORDER BY updated_at DESC LIMIT 1`,
          )
          .get(
            options.bankKey,
            options.setNo,
            options.mode,
            options.materialNo,
          ) as RawSessionRow | undefined)
      : (db
          .prepare(
            `SELECT * FROM qbank_sessions
             WHERE bank_key = ? AND set_no = ? AND mode = ? AND status = 'in_progress'
             ORDER BY updated_at DESC LIMIT 1`,
          )
          .get(options.bankKey, options.setNo, options.mode) as
          | RawSessionRow
          | undefined);
  return row ? mapSessionRow(row) : null;
}

/**
 * 新建或恢复题库模考/练习会话。
 * - 默认 resumeIfActive=true：若有进行中会话直接恢复；
 * - forceNew=true：将同套同模式的旧进行中会话标记为 abandoned 并新建独立会话（保留全部历史 completed 记录）。
 */
export function createQbankSession(
  db: DatabaseSync,
  input: {
    bankKey: string;
    setNo: number;
    mode: QbankSessionMode;
    materialNo?: number | null;
    timeLimitSec?: number | null;
    totalQuestions?: number;
    resumeIfActive?: boolean;
    forceNew?: boolean;
    at?: number;
  },
): QbankSessionRecord {
  const at = input.at ?? Date.now();
  const materialNo = input.materialNo ?? null;
  const timeLimitSec =
    input.timeLimitSec === undefined ? 1500 : input.timeLimitSec;
  const totalQuestions = input.totalQuestions ?? 20;

  let result: QbankSessionRecord | null = null;
  withTransaction(db, () => {
    if (!input.forceNew && input.resumeIfActive !== false) {
      const existing = getActiveQbankSession(db, {
        bankKey: input.bankKey,
        setNo: input.setNo,
        mode: input.mode,
        materialNo,
      });
      if (existing) {
        result = existing;
        return;
      }
    }

    if (input.forceNew) {
      db.prepare(
        `UPDATE qbank_sessions
         SET status = 'abandoned', updated_at = ?
         WHERE bank_key = ? AND set_no = ? AND mode = ? AND status = 'in_progress'`,
      ).run(at, input.bankKey, input.setNo, input.mode);
    }

    const id = `qbs-${randomUUID()}`;
    db.prepare(
      `INSERT INTO qbank_sessions (
         id, bank_key, set_no, mode, status, material_no,
         time_limit_sec, elapsed_sec, current_index,
         answers_json, excluded_json, material_durations_json, question_durations_json,
         total_questions, answered_count, correct_count,
         started_at, updated_at, completed_at
       ) VALUES (?, ?, ?, ?, 'in_progress', ?, ?, 0, 0, '{}', '{}', '{}', '{}', ?, 0, 0, ?, ?, NULL)`,
    ).run(
      id,
      input.bankKey,
      input.setNo,
      input.mode,
      materialNo,
      timeLimitSec,
      totalQuestions,
      at,
      at,
    );
    result = getQbankSessionById(db, id);
  });

  if (!result) {
    throw new Error("创建题库会话失败");
  }
  return result;
}

export function saveQbankSessionProgress(
  db: DatabaseSync,
  input: {
    sessionId: string;
    elapsedSec?: number;
    currentIndex?: number;
    answers?: Record<string, string>;
    excluded?: Record<string, string[]>;
    materialDurationsSec?: Record<string, number>;
    questionDurationsMs?: Record<string, number>;
    at?: number;
  },
): QbankSessionRecord | null {
  const at = input.at ?? Date.now();
  let updated: QbankSessionRecord | null = null;
  withTransaction(db, () => {
    const existing = getQbankSessionById(db, input.sessionId);
    if (!existing || existing.status !== "in_progress") {
      updated = existing;
      return;
    }

    const answers = input.answers ?? existing.answers;
    const excluded = input.excluded ?? existing.excluded;
    const materialDurationsSec =
      input.materialDurationsSec ?? existing.materialDurationsSec;
    const questionDurationsMs =
      input.questionDurationsMs ?? existing.questionDurationsMs;
    const elapsedSec =
      input.elapsedSec !== undefined
        ? Math.max(0, Math.round(input.elapsedSec))
        : existing.elapsedSec;
    const currentIndex =
      input.currentIndex !== undefined
        ? Math.max(
            0,
            Math.min(existing.totalQuestions - 1, Math.trunc(input.currentIndex)),
          )
        : existing.currentIndex;
    const answeredCount = countNonEmptyAnswers(answers);

    db.prepare(
      `UPDATE qbank_sessions
       SET elapsed_sec = ?,
           current_index = ?,
           answers_json = ?,
           excluded_json = ?,
           material_durations_json = ?,
           question_durations_json = ?,
           answered_count = ?,
           updated_at = ?
       WHERE id = ? AND status = 'in_progress'`,
    ).run(
      elapsedSec,
      currentIndex,
      JSON.stringify(answers),
      JSON.stringify(excluded),
      JSON.stringify(materialDurationsSec),
      JSON.stringify(questionDurationsMs),
      answeredCount,
      at,
      input.sessionId,
    );
    updated = getQbankSessionById(db, input.sessionId);
  });
  return updated;
}

export function abandonQbankSession(
  db: DatabaseSync,
  sessionId: string,
  at: number = Date.now(),
): QbankSessionRecord | null {
  withTransaction(db, () => {
    db.prepare(
      `UPDATE qbank_sessions
       SET status = 'abandoned', updated_at = ?
       WHERE id = ? AND status = 'in_progress'`,
    ).run(at, sessionId);
  });
  return getQbankSessionById(db, sessionId);
}

/**
 * 原子交卷：单事务写入 20 题 question_attempts + FSRS-6 question_states 并结算 qbank_sessions。
 * 历史首答成绩（firstAttemptCorrect）始终基于 question_attempts 最早一条记录，重刷模考绝不洗白首答！
 */
export function submitQbankMockSession(
  db: DatabaseSync,
  input: {
    sessionId: string;
    bankKey: string;
    setNo: number;
    gradedQuestions: Array<{
      questionId: string;
      choice: string | null;
      correct: boolean;
      durationMs: number | null;
    }>;
    elapsedSec: number;
    materialDurationsSec: Record<string, number>;
    questionDurationsMs: Record<string, number>;
    examDate?: string | null;
    speedBudgetSec?: number | null;
    at?: number;
  },
): {
  session: QbankSessionRecord;
  schedulesByQuestionId: Record<string, QuestionAttemptScheduleResult>;
} {
  const at = input.at ?? Date.now();
  const courseKey = `qbank:${input.bankKey}`;
  const lessonId = `set-${String(input.setNo).padStart(2, "0")}`;
  const schedulesByQuestionId: Record<string, QuestionAttemptScheduleResult> =
    {};

  let completed: QbankSessionRecord | null = null;
  withTransaction(db, () => {
    const existing = getQbankSessionById(db, input.sessionId);
    if (!existing) {
      throw new Error(`会话不存在: ${input.sessionId}`);
    }
    if (existing.status !== "in_progress") {
      completed = existing;
      return;
    }

    const answersMap: Record<string, string> = {};
    let answeredCount = 0;
    let correctCount = 0;

    for (const item of input.gradedQuestions) {
      const normalizedChoice =
        item.choice && item.choice.trim().length > 0
          ? item.choice.trim()
          : "__GIVE_UP__";
      if (normalizedChoice !== "__GIVE_UP__") {
        answersMap[item.questionId] = normalizedChoice;
        answeredCount += 1;
      }
      if (item.correct) correctCount += 1;

      const schedule = recordQuestionAttempt(db, {
        courseKey,
        questionId: item.questionId,
        lessonId,
        source: "drill",
        choice: normalizedChoice,
        correct: item.correct,
        durationMs: item.durationMs,
        at,
        examDate: input.examDate,
        speedBudgetSec: input.speedBudgetSec,
        inTransaction: true,
      });
      schedulesByQuestionId[item.questionId] = schedule;
    }

    db.prepare(
      `UPDATE qbank_sessions
       SET status = 'completed',
           elapsed_sec = ?,
           answers_json = ?,
           material_durations_json = ?,
           question_durations_json = ?,
           total_questions = ?,
           answered_count = ?,
           correct_count = ?,
           completed_at = ?,
           updated_at = ?
       WHERE id = ?`,
    ).run(
      Math.max(0, Math.round(input.elapsedSec)),
      JSON.stringify(answersMap),
      JSON.stringify(input.materialDurationsSec),
      JSON.stringify(input.questionDurationsMs),
      input.gradedQuestions.length,
      answeredCount,
      correctCount,
      at,
      at,
      input.sessionId,
    );

    completed = getQbankSessionById(db, input.sessionId);
  });

  if (!completed) {
    throw new Error("交卷结算失败");
  }
  return { session: completed, schedulesByQuestionId };
}

export function listQbankSessions(
  db: DatabaseSync,
  options: {
    bankKey: string;
    setNo?: number;
    mode?: QbankSessionMode;
    limit?: number;
  },
): QbankSessionRecord[] {
  if (!hasTable(db, "qbank_sessions")) return [];
  const clauses: string[] = ["bank_key = ?"];
  const params: Array<string | number> = [options.bankKey];
  if (options.setNo !== undefined) {
    clauses.push("set_no = ?");
    params.push(options.setNo);
  }
  if (options.mode) {
    clauses.push("mode = ?");
    params.push(options.mode);
  }
  const limit = Math.max(1, Math.min(200, Math.trunc(options.limit ?? 50)));
  params.push(limit);
  const rows = db
    .prepare(
      `SELECT * FROM qbank_sessions
       WHERE ${clauses.join(" AND ")}
       ORDER BY updated_at DESC
       LIMIT ?`,
    )
    .all(...params) as unknown as RawSessionRow[];
  return rows.map(mapSessionRow);
}

function parseSetNoFromLessonId(lessonId: string | null): number | null {
  if (!lessonId) return null;
  const m = /^set-(\d+)$/.exec(lessonId);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function emptyQbankBankStats(bankKey: string): QbankBankStats {
  return {
    bankKey,
    courseKey: `qbank:${bankKey}`,
    totalAnswered: 0,
    firstAttemptSamples: 0,
    firstAttemptCorrect: 0,
    latestCorrect: 0,
    dueReviews: 0,
    scheduledReviews: 0,
    leechCount: 0,
    wrongCount: 0,
    favoritesCount: 0,
    completedMockSessions: 0,
    bySet: {},
    recentSessions: [],
  };
}

export function getQbankBankStats(
  db: DatabaseSync,
  bankKey: string,
  now: number = Date.now(),
): QbankBankStats {
  const courseKey = `qbank:${bankKey}`;
  const stats = emptyQbankBankStats(bankKey);

  const ensureSet = (setNo: number): QbankSetProgressStats => {
    let entry = stats.bySet[setNo];
    if (!entry) {
      entry = {
        setNo,
        answeredQuestions: 0,
        firstAttemptSamples: 0,
        firstAttemptCorrect: 0,
        latestCorrect: 0,
        completedMockCount: 0,
        bestMockCorrect: null,
        latestMockCorrect: null,
        latestMockElapsedSec: null,
        latestMockAt: null,
        activeMockSession: null,
      };
      stats.bySet[setNo] = entry;
    }
    return entry;
  };

  // 1. question_states 聚合（收藏、FSRS 到期、顽固错题；带缺表守卫）
  const stateRows = hasTable(db, "question_states")
    ? (db
        .prepare(
          `SELECT question_id, lesson_id, favorite, due_at, streak,
                  first_attempt_untraceable, error_tags_json, leech
           FROM question_states WHERE course_key = ?`,
        )
        .all(courseKey) as Array<{
        question_id: string;
        lesson_id: string | null;
        favorite: number;
        due_at: number | null;
        streak: number;
        first_attempt_untraceable: number;
        error_tags_json: string | null;
        leech: number;
      }>)
    : [];

  const untraceable = new Set<string>();
  const stateMetaByQ = new Map<
    string,
    {
      lessonId: string | null;
      dueAt: number | null;
      streak: number;
      hasTags: boolean;
    }
  >();

  for (const row of stateRows) {
    if (row.favorite === 1) stats.favoritesCount += 1;
    if (row.leech === 1) stats.leechCount += 1;
    if (row.due_at !== null) {
      if (row.due_at <= now) stats.dueReviews += 1;
      else stats.scheduledReviews += 1;
    }
    if (row.first_attempt_untraceable === 1) untraceable.add(row.question_id);
    let hasTags = false;
    if (row.error_tags_json) {
      try {
        const parsed: unknown = JSON.parse(row.error_tags_json);
        hasTags = Array.isArray(parsed) && parsed.length > 0;
      } catch {
        hasTags = false;
      }
    }
    stateMetaByQ.set(row.question_id, {
      lessonId: row.lesson_id,
      dueAt: row.due_at,
      streak: row.streak,
      hasTags,
    });
  }

  // 2. question_attempts 按最早/最新聚合（保证首答口径不被重刷洗白；带缺表守卫）
  const attemptRows = hasTable(db, "question_attempts")
    ? (db
        .prepare(
          `SELECT question_id, lesson_id, correct
           FROM question_attempts
           WHERE course_key = ?
           ORDER BY at ASC, id ASC`,
        )
        .all(courseKey) as Array<{
        question_id: string;
        lesson_id: string | null;
        correct: number;
      }>)
    : [];

  const perQ = new Map<
    string,
    { lessonId: string | null; first: number; latest: number }
  >();
  for (const row of attemptRows) {
    const existing = perQ.get(row.question_id);
    if (!existing) {
      perQ.set(row.question_id, {
        lessonId: row.lesson_id,
        first: row.correct,
        latest: row.correct,
      });
    } else {
      existing.latest = row.correct;
      if (!existing.lessonId && row.lesson_id) existing.lessonId = row.lesson_id;
    }
  }

  for (const [qId, qStats] of perQ) {
    stats.totalAnswered += 1;
    if (qStats.latest === 1) stats.latestCorrect += 1;
    const isUntraceable = untraceable.has(qId);
    if (!isUntraceable) {
      stats.firstAttemptSamples += 1;
      if (qStats.first === 1) stats.firstAttemptCorrect += 1;
    }
    const meta = stateMetaByQ.get(qId);
    if (
      qStats.latest === 0 ||
      (!isUntraceable && qStats.first === 0) ||
      meta?.hasTags ||
      (meta?.dueAt !== null && meta?.streak === 0 && qStats.latest !== 1)
    ) {
      stats.wrongCount += 1;
    }

    const setNo =
      parseSetNoFromLessonId(qStats.lessonId ?? meta?.lessonId ?? null) ??
      (() => {
        const m = /-s(\d+)-q\d+$/.exec(qId);
        return m ? Number(m[1]) : null;
      })();
    if (setNo) {
      const s = ensureSet(setNo);
      s.answeredQuestions += 1;
      if (qStats.latest === 1) s.latestCorrect += 1;
      if (!isUntraceable) {
        s.firstAttemptSamples += 1;
        if (qStats.first === 1) s.firstAttemptCorrect += 1;
      }
    }
  }

  // 3. qbank_sessions 全量 SQL 聚合（解除 200 条上限，支持任意次数历史模考统计）
  if (hasTable(db, "qbank_sessions")) {
    stats.recentSessions = listQbankSessions(db, { bankKey, limit: 20 });

    // 3a. 已完成整套模考：按套全量聚合次数与历史最高分
    const aggRows = db
      .prepare(
        `SELECT set_no,
                COUNT(*) AS completed_count,
                MAX(correct_count) AS best_correct
         FROM qbank_sessions
         WHERE bank_key = ? AND mode = 'mock' AND status = 'completed'
         GROUP BY set_no`,
      )
      .all(bankKey) as Array<{
      set_no: number;
      completed_count: number;
      best_correct: number;
    }>;
    for (const row of aggRows) {
      const setEntry = ensureSet(row.set_no);
      setEntry.completedMockCount = row.completed_count;
      setEntry.bestMockCorrect = row.best_correct;
      stats.completedMockSessions += row.completed_count;
    }

    // 3b. 每套最近一次已完成模考成绩与耗时
    const latestCompletedRows = db
      .prepare(
        `SELECT set_no, correct_count, elapsed_sec,
                COALESCE(completed_at, updated_at) AS done_at
         FROM qbank_sessions
         WHERE bank_key = ? AND mode = 'mock' AND status = 'completed'
         ORDER BY COALESCE(completed_at, updated_at) DESC, updated_at DESC`,
      )
      .all(bankKey) as Array<{
      set_no: number;
      correct_count: number;
      elapsed_sec: number;
      done_at: number;
    }>;
    const seenLatestSet = new Set<number>();
    for (const row of latestCompletedRows) {
      if (seenLatestSet.has(row.set_no)) continue;
      seenLatestSet.add(row.set_no);
      const setEntry = ensureSet(row.set_no);
      setEntry.latestMockAt = row.done_at;
      setEntry.latestMockCorrect = row.correct_count;
      setEntry.latestMockElapsedSec = row.elapsed_sec;
    }

    // 3c. 每套进行中的模考会话（断点续做）
    const activeRows = db
      .prepare(
        `SELECT * FROM qbank_sessions
         WHERE bank_key = ? AND mode = 'mock' AND status = 'in_progress'
         ORDER BY updated_at DESC`,
      )
      .all(bankKey) as unknown as RawSessionRow[];
    for (const row of activeRows) {
      const setEntry = ensureSet(row.set_no);
      if (!setEntry.activeMockSession) {
        setEntry.activeMockSession = mapSessionRow(row);
      }
    }
  }

  return stats;
}
