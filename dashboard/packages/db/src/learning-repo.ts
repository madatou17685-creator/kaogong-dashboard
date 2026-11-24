import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "./db.ts";

export type LessonStatus = "unstarted" | "methods_read" | "mastered";
export type AttemptSource = "lesson" | "practice" | "drill";

export const LEARNING_REVIEW_INTERVAL_DAYS = [3, 7, 14] as const;
export const LEARNING_MAX_DURATION_MS = 30 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const LEARNING_ERROR_TAGS = [
  "不会",
  "方法不熟",
  "审题",
  "计算",
  "粗心",
] as const;
export type LearningErrorTag = (typeof LEARNING_ERROR_TAGS)[number];
const ERROR_TAG_SET = new Set<string>(LEARNING_ERROR_TAGS);

export interface LearningAttemptRecord {
  id: number;
  courseKey: string;
  questionId: string;
  lessonId: string | null;
  source: AttemptSource;
  choice: string;
  correct: boolean;
  durationMs: number | null;
  at: number;
}

export interface LearningQuestionState {
  courseKey: string;
  questionId: string;
  lessonId: string | null;
  currentChoice: string | null;
  currentCorrect: boolean | null;
  currentAt: number | null;
  draftChoice: string | null;
  draftExcludedKeys: string[];
  draftPayload: string | null;
  favorite: boolean;
  errorTags: LearningErrorTag[];
  dueAt: number | null;
  streak: number;
  firstAttemptUntraceable: boolean;
  attemptCount: number;
  firstAttemptCorrect: boolean | null;
  latestAttemptCorrect: boolean | null;
  latestAttemptAt: number | null;
}

export interface LearningLessonState {
  courseKey: string;
  lessonId: string;
  status: LessonStatus;
  readPercent: number;
  bookmarked: boolean;
  lastVisitedAt: number | null;
  methodsReadAt: number | null;
  masteredAt: number | null;
}

export interface LearningNoteRecord {
  courseKey: string;
  targetId: string;
  lessonId: string | null;
  noteText: string;
  updatedAt: number;
}

export interface LearningAnnotationRecord {
  courseKey: string;
  targetId: string;
  strokesJson: string;
  aspect: number | null;
  updatedAt: number;
}

export interface LearningDrillRunRecord {
  id: string;
  courseKey: string;
  kind: string;
  chapter: number | null;
  size: number;
  correct: number;
  durationMs: number;
  at: number;
}

export interface CourseLearningSummary {
  courseKey: string;
  lastLessonId: string | null;
  lastVisitedAt: number | null;
  methodsReadLessons: number;
  masteredLessons: number;
  answeredQuestions: number;
  firstAttemptSamples: number;
  firstAttemptCorrect: number;
  latestCorrect: number;
  dueReviews: number;
  scheduledReviews: number;
  favoritesCount: number;
  notesCount: number;
  bookmarksCount: number;
}

export interface CourseLearningSnapshot {
  courseKey: string;
  lastLessonId: string | null;
  lastVisitedAt: number | null;
  lessons: Record<string, LearningLessonState>;
  questions: Record<string, LearningQuestionState>;
  notes: Record<string, LearningNoteRecord>;
  annotations: Record<string, LearningAnnotationRecord>;
  drillRuns: LearningDrillRunRecord[];
}

export interface DueReviewItem {
  courseKey: string;
  questionId: string;
  lessonId: string | null;
  dueAt: number;
  streak: number;
  errorTags: LearningErrorTag[];
  attemptCount: number;
  latestAttemptAt: number | null;
  isDue: boolean;
}

export interface PracticeQuestionLedgerItem {
  courseKey: string;
  questionId: string;
  lessonId: string | null;
  favorite: boolean;
  errorTags: LearningErrorTag[];
  dueAt: number | null;
  isDue: boolean;
  streak: number;
  attemptCount: number;
  firstAttemptCorrect: boolean | null;
  latestAttemptCorrect: boolean | null;
  latestAttemptAt: number | null;
}

export interface PracticeLedgerSnapshot {
  questions: PracticeQuestionLedgerItem[];
  recentRuns: LearningDrillRunRecord[];
}

export interface NotebookBookmarkItem {
  courseKey: string;
  lessonId: string;
  status: LessonStatus;
  lastVisitedAt: number | null;
}

export interface NotebookSnapshot {
  wrongQuestions: PracticeQuestionLedgerItem[];
  favorites: PracticeQuestionLedgerItem[];
  notes: LearningNoteRecord[];
  bookmarks: NotebookBookmarkItem[];
}

function clampDurationMs(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  if (value > LEARNING_MAX_DURATION_MS) return null;
  return Math.round(value);
}

function normalizeErrorTags(tags: readonly string[]): LearningErrorTag[] {
  const out: LearningErrorTag[] = [];
  for (const tag of tags) {
    if (ERROR_TAG_SET.has(tag) && !out.includes(tag as LearningErrorTag)) {
      out.push(tag as LearningErrorTag);
    }
  }
  return out;
}

export function computeNextReviewSchedule(
  prevStreak: number,
  prevDueAt: number | null,
  correct: boolean,
  at: number,
): { streak: number; dueAt: number | null } {
  if (!correct) {
    // 答错安排次日（24h 后）进入复习，避免 0 秒立即到期破坏间隔提取效应
    return { streak: 0, dueAt: at + DAY_MS };
  }
  const inReviewQueue = prevDueAt !== null || prevStreak > 0;
  if (!inReviewQueue) {
    // 首答一次做对，不进入间隔复习队列
    return { streak: 0, dueAt: null };
  }
  const streak = prevStreak + 1;
  if (streak > LEARNING_REVIEW_INTERVAL_DAYS.length) {
    // 连续答对走完 3→7→14 天共 3 轮复习后正式毕业，清出队列
    return { streak, dueAt: null };
  }
  const days = LEARNING_REVIEW_INTERVAL_DAYS[streak - 1] ?? 14;
  return { streak, dueAt: at + days * DAY_MS };
}

function parseJsonStringArray(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return [];
  }
}

export function recordLessonVisit(
  db: DatabaseSync,
  input: { courseKey: string; lessonId: string; at?: number },
): void {
  const at = input.at ?? Date.now();
  withTransaction(db, () => {
    db.prepare(
      `INSERT INTO course_meta (course_key, last_lesson_id, last_visited_at)
       VALUES (?, ?, ?)
       ON CONFLICT(course_key) DO UPDATE SET
         last_lesson_id = excluded.last_lesson_id,
         last_visited_at = MAX(COALESCE(course_meta.last_visited_at, 0), excluded.last_visited_at)`,
    ).run(input.courseKey, input.lessonId, at);

    db.prepare(
      `INSERT INTO lesson_progress (course_key, lesson_id, status, last_visited_at)
       VALUES (?, ?, 'unstarted', ?)
       ON CONFLICT(course_key, lesson_id) DO UPDATE SET
         last_visited_at = MAX(COALESCE(lesson_progress.last_visited_at, 0), excluded.last_visited_at)`,
    ).run(input.courseKey, input.lessonId, at);
  });
}

export function setLessonStatus(
  db: DatabaseSync,
  input: {
    courseKey: string;
    lessonId: string;
    status?: LessonStatus;
    readPercent?: number;
    at?: number;
  },
): void {
  const at = input.at ?? Date.now();
  const status = input.status ?? "methods_read";
  const pct =
    input.readPercent === undefined
      ? status === "unstarted"
        ? 0
        : 100
      : Math.min(100, Math.max(0, Math.round(input.readPercent)));

  withTransaction(db, () => {
    const existing = db
      .prepare(
        `SELECT status, read_percent, methods_read_at, mastered_at
         FROM lesson_progress WHERE course_key = ? AND lesson_id = ?`,
      )
      .get(input.courseKey, input.lessonId) as
      | {
          status: LessonStatus;
          read_percent: number;
          methods_read_at: number | null;
          mastered_at: number | null;
        }
      | undefined;

    const rank: Record<LessonStatus, number> = {
      unstarted: 0,
      methods_read: 1,
      mastered: 2,
    };
    const nextStatus =
      existing && rank[existing.status] > rank[status]
        ? existing.status
        : status;
    const nextPct = Math.max(existing?.read_percent ?? 0, pct);
    const methodsReadAt =
      nextStatus !== "unstarted" ? (existing?.methods_read_at ?? at) : null;
    const masteredAt =
      nextStatus === "mastered" ? (existing?.mastered_at ?? at) : null;

    db.prepare(
      `INSERT INTO lesson_progress (
         course_key, lesson_id, status, read_percent, last_visited_at, methods_read_at, mastered_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(course_key, lesson_id) DO UPDATE SET
         status = excluded.status,
         read_percent = excluded.read_percent,
         methods_read_at = COALESCE(lesson_progress.methods_read_at, excluded.methods_read_at),
         mastered_at = COALESCE(lesson_progress.mastered_at, excluded.mastered_at)`,
    ).run(
      input.courseKey,
      input.lessonId,
      nextStatus,
      nextPct,
      at,
      methodsReadAt,
      masteredAt,
    );
  });
}

export function toggleLessonBookmark(
  db: DatabaseSync,
  input: { courseKey: string; lessonId: string },
): boolean {
  let next = true;
  withTransaction(db, () => {
    const row = db
      .prepare(
        `SELECT bookmarked FROM lesson_progress WHERE course_key = ? AND lesson_id = ?`,
      )
      .get(input.courseKey, input.lessonId) as { bookmarked: number } | undefined;
    next = !(row?.bookmarked === 1);
    db.prepare(
      `INSERT INTO lesson_progress (course_key, lesson_id, bookmarked)
       VALUES (?, ?, ?)
       ON CONFLICT(course_key, lesson_id) DO UPDATE SET
         bookmarked = excluded.bookmarked`,
    ).run(input.courseKey, input.lessonId, next ? 1 : 0);
  });
  return next;
}

export function recordQuestionAttempt(
  db: DatabaseSync,
  input: {
    courseKey: string;
    questionId: string;
    lessonId?: string | null;
    source?: AttemptSource;
    choice: string;
    correct: boolean;
    durationMs?: number | null;
    at?: number;
  },
): { streak: number; dueAt: number | null } {
  const at = input.at ?? Date.now();
  const source = input.source ?? "lesson";
  const durationMs = clampDurationMs(input.durationMs);
  let schedule: { streak: number; dueAt: number | null } = {
    streak: 0,
    dueAt: null,
  };

  withTransaction(db, () => {
    const existing = db
      .prepare(
        `SELECT streak, due_at, lesson_id FROM question_states WHERE course_key = ? AND question_id = ?`,
      )
      .get(input.courseKey, input.questionId) as
      | { streak: number; due_at: number | null; lesson_id: string | null }
      | undefined;

    schedule = computeNextReviewSchedule(
      existing?.streak ?? 0,
      existing?.due_at ?? null,
      input.correct,
      at,
    );

    db.prepare(
      `INSERT INTO question_attempts (
         course_key, question_id, lesson_id, source, choice, correct, duration_ms, at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      input.courseKey,
      input.questionId,
      input.lessonId ?? existing?.lesson_id ?? null,
      source,
      input.choice,
      input.correct ? 1 : 0,
      durationMs,
      at,
    );

    db.prepare(
      `INSERT INTO question_states (
         course_key, question_id, lesson_id,
         current_choice, current_correct, current_at,
         draft_choice, draft_excluded_json, draft_payload, draft_updated_at,
         due_at, streak
       ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?)
       ON CONFLICT(course_key, question_id) DO UPDATE SET
         lesson_id = COALESCE(excluded.lesson_id, question_states.lesson_id),
         current_choice = excluded.current_choice,
         current_correct = excluded.current_correct,
         current_at = excluded.current_at,
         draft_choice = NULL,
         draft_excluded_json = NULL,
         draft_payload = NULL,
         draft_updated_at = NULL,
         due_at = excluded.due_at,
         streak = excluded.streak`,
    ).run(
      input.courseKey,
      input.questionId,
      input.lessonId ?? null,
      input.choice,
      input.correct ? 1 : 0,
      at,
      schedule.dueAt,
      schedule.streak,
    );
  });

  return schedule;
}

export function saveQuestionDraft(
  db: DatabaseSync,
  input: {
    courseKey: string;
    questionId: string;
    lessonId?: string | null;
    choice: string | null;
    excludedKeys: readonly string[];
    payload?: string | null;
    at?: number;
  },
): void {
  const at = input.at ?? Date.now();
  const excluded = [...new Set(input.excludedKeys)];
  const choice =
    input.choice !== null && excluded.includes(input.choice)
      ? null
      : input.choice;
  const payload =
    typeof input.payload === "string" && input.payload.length > 0
      ? input.payload.slice(0, 4096)
      : null;

  withTransaction(db, () => {
    db.prepare(
      `INSERT INTO question_states (
         course_key, question_id, lesson_id,
         draft_choice, draft_excluded_json, draft_payload, draft_updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(course_key, question_id) DO UPDATE SET
         lesson_id = COALESCE(excluded.lesson_id, question_states.lesson_id),
         draft_choice = excluded.draft_choice,
         draft_excluded_json = excluded.draft_excluded_json,
         draft_payload = excluded.draft_payload,
         draft_updated_at = excluded.draft_updated_at`,
    ).run(
      input.courseKey,
      input.questionId,
      input.lessonId ?? null,
      choice,
      excluded.length > 0 ? JSON.stringify(excluded) : null,
      payload,
      at,
    );
  });
}

export function redoQuestions(
  db: DatabaseSync,
  input: { courseKey: string; questionIds: readonly string[] },
): void {
  if (input.questionIds.length === 0) return;
  withTransaction(db, () => {
    const stmt = db.prepare(
      `UPDATE question_states
       SET current_choice = NULL,
           current_correct = NULL,
           current_at = NULL,
           draft_choice = NULL,
           draft_excluded_json = NULL,
           draft_payload = NULL,
           draft_updated_at = NULL
       WHERE course_key = ? AND question_id = ?`,
    );
    for (const questionId of input.questionIds) {
      stmt.run(input.courseKey, questionId);
    }
  });
}

export function setQuestionErrorTags(
  db: DatabaseSync,
  input: {
    courseKey: string;
    questionId: string;
    tags: readonly string[];
    at?: number;
  },
): LearningErrorTag[] {
  const at = input.at ?? Date.now();
  const normalized = normalizeErrorTags(input.tags);
  withTransaction(db, () => {
    db.prepare(
      `INSERT INTO question_states (
         course_key, question_id, error_tags_json, error_tags_updated_at
       ) VALUES (?, ?, ?, ?)
       ON CONFLICT(course_key, question_id) DO UPDATE SET
         error_tags_json = excluded.error_tags_json,
         error_tags_updated_at = excluded.error_tags_updated_at`,
    ).run(
      input.courseKey,
      input.questionId,
      normalized.length > 0 ? JSON.stringify(normalized) : null,
      normalized.length > 0 ? at : null,
    );
  });
  return normalized;
}

export function toggleQuestionFavorite(
  db: DatabaseSync,
  input: { courseKey: string; questionId: string; lessonId?: string | null },
): boolean {
  let next = true;
  withTransaction(db, () => {
    const row = db
      .prepare(
        `SELECT favorite FROM question_states WHERE course_key = ? AND question_id = ?`,
      )
      .get(input.courseKey, input.questionId) as { favorite: number } | undefined;
    next = !(row?.favorite === 1);
    db.prepare(
      `INSERT INTO question_states (course_key, question_id, lesson_id, favorite)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(course_key, question_id) DO UPDATE SET
         lesson_id = COALESCE(excluded.lesson_id, question_states.lesson_id),
         favorite = excluded.favorite`,
    ).run(input.courseKey, input.questionId, input.lessonId ?? null, next ? 1 : 0);
  });
  return next;
}

export function saveUserNote(
  db: DatabaseSync,
  input: {
    courseKey: string;
    targetId: string;
    lessonId?: string | null;
    text: string;
    at?: number;
  },
): void {
  const at = input.at ?? Date.now();
  withTransaction(db, () => {
    if (input.text.trim().length === 0) {
      db.prepare(
        `DELETE FROM user_notes WHERE course_key = ? AND target_id = ?`,
      ).run(input.courseKey, input.targetId);
      return;
    }
    db.prepare(
      `INSERT INTO user_notes (course_key, target_id, lesson_id, note_text, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(course_key, target_id) DO UPDATE SET
         lesson_id = COALESCE(excluded.lesson_id, user_notes.lesson_id),
         note_text = excluded.note_text,
         updated_at = excluded.updated_at`,
    ).run(
      input.courseKey,
      input.targetId,
      input.lessonId ?? null,
      input.text,
      at,
    );
  });
}

export function saveUserAnnotation(
  db: DatabaseSync,
  input: {
    courseKey: string;
    targetId: string;
    strokesJson: string;
    aspect?: number | null;
    at?: number;
  },
): void {
  const at = input.at ?? Date.now();
  let isEmpty = false;
  try {
    const parsed: unknown = JSON.parse(input.strokesJson);
    isEmpty = Array.isArray(parsed) && parsed.length === 0;
  } catch {
    isEmpty = false;
  }
  withTransaction(db, () => {
    if (isEmpty) {
      db.prepare(
        `DELETE FROM user_annotations WHERE course_key = ? AND target_id = ?`,
      ).run(input.courseKey, input.targetId);
      return;
    }
    const aspect =
      typeof input.aspect === "number" &&
      Number.isFinite(input.aspect) &&
      input.aspect > 0
        ? input.aspect
        : null;
    db.prepare(
      `INSERT INTO user_annotations (course_key, target_id, strokes_json, aspect, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(course_key, target_id) DO UPDATE SET
         strokes_json = excluded.strokes_json,
         aspect = COALESCE(excluded.aspect, user_annotations.aspect),
         updated_at = excluded.updated_at`,
    ).run(input.courseKey, input.targetId, input.strokesJson, aspect, at);
  });
}

export function recordDrillRun(
  db: DatabaseSync,
  run: LearningDrillRunRecord,
): void {
  withTransaction(db, () => {
    db.prepare(
      `INSERT INTO drill_runs (id, course_key, kind, chapter, size, correct, duration_ms, at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO NOTHING`,
    ).run(
      run.id,
      run.courseKey,
      run.kind,
      run.chapter,
      run.size,
      run.correct,
      run.durationMs,
      run.at,
    );
  });
}

export function getCourseLearningSnapshot(
  db: DatabaseSync,
  courseKey: string,
): CourseLearningSnapshot {
  const meta = db
    .prepare(
      `SELECT last_lesson_id, last_visited_at FROM course_meta WHERE course_key = ?`,
    )
    .get(courseKey) as
    | { last_lesson_id: string | null; last_visited_at: number | null }
    | undefined;

  const lessons: Record<string, LearningLessonState> = {};
  const lessonRows = db
    .prepare(
      `SELECT course_key, lesson_id, status, read_percent, bookmarked, last_visited_at, methods_read_at, mastered_at
       FROM lesson_progress WHERE course_key = ?`,
    )
    .all(courseKey) as Array<{
    course_key: string;
    lesson_id: string;
    status: LessonStatus;
    read_percent: number;
    bookmarked: number;
    last_visited_at: number | null;
    methods_read_at: number | null;
    mastered_at: number | null;
  }>;
  for (const row of lessonRows) {
    lessons[row.lesson_id] = {
      courseKey: row.course_key,
      lessonId: row.lesson_id,
      status: row.status,
      readPercent: row.read_percent,
      bookmarked: row.bookmarked === 1,
      lastVisitedAt: row.last_visited_at,
      methodsReadAt: row.methods_read_at,
      masteredAt: row.mastered_at,
    };
  }

  const attemptStats = new Map<
    string,
    {
      count: number;
      firstCorrect: boolean | null;
      latestCorrect: boolean | null;
      latestAt: number | null;
    }
  >();
  const attemptRows = db
    .prepare(
      `SELECT question_id, correct, at
       FROM question_attempts
       WHERE course_key = ?
       ORDER BY at ASC, id ASC`,
    )
    .all(courseKey) as Array<{
    question_id: string;
    correct: number;
    at: number;
  }>;
  for (const row of attemptRows) {
    const existing = attemptStats.get(row.question_id);
    if (!existing) {
      attemptStats.set(row.question_id, {
        count: 1,
        firstCorrect: row.correct === 1,
        latestCorrect: row.correct === 1,
        latestAt: row.at,
      });
    } else {
      existing.count += 1;
      existing.latestCorrect = row.correct === 1;
      existing.latestAt = row.at;
    }
  }

  const questions: Record<string, LearningQuestionState> = {};
  const qRows = db
    .prepare(
      `SELECT * FROM question_states WHERE course_key = ?`,
    )
    .all(courseKey) as Array<{
    course_key: string;
    question_id: string;
    lesson_id: string | null;
    current_choice: string | null;
    current_correct: number | null;
    current_at: number | null;
    draft_choice: string | null;
    draft_excluded_json: string | null;
    draft_payload: string | null;
    favorite: number;
    error_tags_json: string | null;
    due_at: number | null;
    streak: number;
    first_attempt_untraceable: number;
  }>;
  for (const row of qRows) {
    const stats = attemptStats.get(row.question_id);
    questions[row.question_id] = {
      courseKey: row.course_key,
      questionId: row.question_id,
      lessonId: row.lesson_id,
      currentChoice: row.current_choice,
      currentCorrect:
        row.current_correct === null ? null : row.current_correct === 1,
      currentAt: row.current_at,
      draftChoice: row.draft_choice,
      draftExcludedKeys: parseJsonStringArray(row.draft_excluded_json),
      draftPayload: row.draft_payload,
      favorite: row.favorite === 1,
      errorTags: normalizeErrorTags(parseJsonStringArray(row.error_tags_json)),
      dueAt: row.due_at,
      streak: row.streak,
      firstAttemptUntraceable: row.first_attempt_untraceable === 1,
      attemptCount: stats?.count ?? 0,
      firstAttemptCorrect:
        row.first_attempt_untraceable === 1
          ? null
          : (stats?.firstCorrect ?? null),
      latestAttemptCorrect: stats?.latestCorrect ?? null,
      latestAttemptAt: stats?.latestAt ?? null,
    };
  }

  const notes: Record<string, LearningNoteRecord> = {};
  const noteRows = db
    .prepare(`SELECT * FROM user_notes WHERE course_key = ?`)
    .all(courseKey) as Array<{
    course_key: string;
    target_id: string;
    lesson_id: string | null;
    note_text: string;
    updated_at: number;
  }>;
  for (const row of noteRows) {
    notes[row.target_id] = {
      courseKey: row.course_key,
      targetId: row.target_id,
      lessonId: row.lesson_id,
      noteText: row.note_text,
      updatedAt: row.updated_at,
    };
  }

  const annotations: Record<string, LearningAnnotationRecord> = {};
  const annRows = db
    .prepare(`SELECT * FROM user_annotations WHERE course_key = ?`)
    .all(courseKey) as Array<{
    course_key: string;
    target_id: string;
    strokes_json: string;
    aspect: number | null;
    updated_at: number;
  }>;
  for (const row of annRows) {
    annotations[row.target_id] = {
      courseKey: row.course_key,
      targetId: row.target_id,
      strokesJson: row.strokes_json,
      aspect: row.aspect,
      updatedAt: row.updated_at,
    };
  }

  const drillRows = db
    .prepare(
      `SELECT id, course_key, kind, chapter, size, correct, duration_ms, at
       FROM drill_runs WHERE course_key = ? ORDER BY at DESC LIMIT 50`,
    )
    .all(courseKey) as Array<{
    id: string;
    course_key: string;
    kind: string;
    chapter: number | null;
    size: number;
    correct: number;
    duration_ms: number;
    at: number;
  }>;

  return {
    courseKey,
    lastLessonId: meta?.last_lesson_id ?? null,
    lastVisitedAt: meta?.last_visited_at ?? null,
    lessons,
    questions,
    notes,
    annotations,
    drillRuns: drillRows.map((row) => ({
      id: row.id,
      courseKey: row.course_key,
      kind: row.kind,
      chapter: row.chapter,
      size: row.size,
      correct: row.correct,
      durationMs: row.duration_ms,
      at: row.at,
    })),
  };
}

export function getAllCourseSummaries(
  db: DatabaseSync,
  now: number = Date.now(),
): Record<string, CourseLearningSummary> {
  const summaries = new Map<string, CourseLearningSummary>();
  const ensure = (courseKey: string): CourseLearningSummary => {
    let entry = summaries.get(courseKey);
    if (!entry) {
      entry = {
        courseKey,
        lastLessonId: null,
        lastVisitedAt: null,
        methodsReadLessons: 0,
        masteredLessons: 0,
        answeredQuestions: 0,
        firstAttemptSamples: 0,
        firstAttemptCorrect: 0,
        latestCorrect: 0,
        dueReviews: 0,
        scheduledReviews: 0,
        favoritesCount: 0,
        notesCount: 0,
        bookmarksCount: 0,
      };
      summaries.set(courseKey, entry);
    }
    return entry;
  };

  const metaRows = db
    .prepare(`SELECT course_key, last_lesson_id, last_visited_at FROM course_meta`)
    .all() as Array<{
    course_key: string;
    last_lesson_id: string | null;
    last_visited_at: number | null;
  }>;
  for (const row of metaRows) {
    const s = ensure(row.course_key);
    s.lastLessonId = row.last_lesson_id;
    s.lastVisitedAt = row.last_visited_at;
  }

  const lessonRows = db
    .prepare(`SELECT course_key, status, bookmarked FROM lesson_progress`)
    .all() as Array<{
    course_key: string;
    status: LessonStatus;
    bookmarked: number;
  }>;
  for (const row of lessonRows) {
    const s = ensure(row.course_key);
    if (row.status === "methods_read") s.methodsReadLessons += 1;
    if (row.status === "mastered") {
      s.methodsReadLessons += 1;
      s.masteredLessons += 1;
    }
    if (row.bookmarked === 1) s.bookmarksCount += 1;
  }

  const stateRows = db
    .prepare(
      `SELECT course_key, question_id, favorite, due_at, first_attempt_untraceable
       FROM question_states`,
    )
    .all() as Array<{
    course_key: string;
    question_id: string;
    favorite: number;
    due_at: number | null;
    first_attempt_untraceable: number;
  }>;
  const untraceable = new Set<string>();
  for (const row of stateRows) {
    const s = ensure(row.course_key);
    if (row.favorite === 1) s.favoritesCount += 1;
    if (row.due_at !== null) {
      if (row.due_at <= now) s.dueReviews += 1;
      else s.scheduledReviews += 1;
    }
    if (row.first_attempt_untraceable === 1) {
      untraceable.add(`${row.course_key}::${row.question_id}`);
    }
  }

  const attemptRows = db
    .prepare(
      `SELECT course_key, question_id, correct
       FROM question_attempts ORDER BY at ASC, id ASC`,
    )
    .all() as Array<{ course_key: string; question_id: string; correct: number }>;
  const perQuestion = new Map<
    string,
    { courseKey: string; first: number; latest: number }
  >();
  for (const row of attemptRows) {
    const k = `${row.course_key}::${row.question_id}`;
    const existing = perQuestion.get(k);
    if (!existing) {
      perQuestion.set(k, {
        courseKey: row.course_key,
        first: row.correct,
        latest: row.correct,
      });
    } else {
      existing.latest = row.correct;
    }
  }
  for (const [k, stats] of perQuestion) {
    const s = ensure(stats.courseKey);
    s.answeredQuestions += 1;
    if (stats.latest === 1) s.latestCorrect += 1;
    if (!untraceable.has(k)) {
      s.firstAttemptSamples += 1;
      if (stats.first === 1) s.firstAttemptCorrect += 1;
    }
  }

  const noteRows = db
    .prepare(`SELECT course_key, COUNT(*) as cnt FROM user_notes GROUP BY course_key`)
    .all() as Array<{ course_key: string; cnt: number }>;
  for (const row of noteRows) {
    ensure(row.course_key).notesCount = row.cnt;
  }

  return Object.fromEntries(summaries);
}

export function getDueReviewQueue(
  db: DatabaseSync,
  options: { courseKey?: string; now?: number; includeScheduled?: boolean } = {},
): DueReviewItem[] {
  const now = options.now ?? Date.now();
  const whereCourse = options.courseKey ? "AND qs.course_key = ?" : "";
  const whereDue = options.includeScheduled ? "qs.due_at IS NOT NULL" : "qs.due_at <= ?";
  const params: Array<string | number> = [];
  if (!options.includeScheduled) params.push(now);
  if (options.courseKey) params.push(options.courseKey);

  const rows = db
    .prepare(
      `SELECT qs.course_key, qs.question_id, qs.lesson_id, qs.due_at, qs.streak, qs.error_tags_json,
              (SELECT COUNT(*) FROM question_attempts qa WHERE qa.course_key = qs.course_key AND qa.question_id = qs.question_id) AS attempt_count,
              (SELECT MAX(qa.at) FROM question_attempts qa WHERE qa.course_key = qs.course_key AND qa.question_id = qs.question_id) AS latest_at
       FROM question_states qs
       WHERE ${whereDue} ${whereCourse}
       ORDER BY qs.due_at ASC, qs.course_key ASC, qs.question_id ASC`,
    )
    .all(...params) as Array<{
    course_key: string;
    question_id: string;
    lesson_id: string | null;
    due_at: number;
    streak: number;
    error_tags_json: string | null;
    attempt_count: number;
    latest_at: number | null;
  }>;

  return rows.map((row) => ({
    courseKey: row.course_key,
    questionId: row.question_id,
    lessonId: row.lesson_id,
    dueAt: row.due_at,
    streak: row.streak,
    errorTags: normalizeErrorTags(parseJsonStringArray(row.error_tags_json)),
    attemptCount: row.attempt_count,
    latestAttemptAt: row.latest_at,
    isDue: row.due_at <= now,
  }));
}

function loadAllQuestionLedgerItems(
  db: DatabaseSync,
  now: number,
): PracticeQuestionLedgerItem[] {
  const attemptStats = new Map<
    string,
    {
      count: number;
      firstCorrect: boolean | null;
      latestCorrect: boolean | null;
      latestAt: number | null;
    }
  >();
  const attemptRows = db
    .prepare(
      `SELECT course_key, question_id, correct, at
       FROM question_attempts
       ORDER BY at ASC, id ASC`,
    )
    .all() as Array<{
    course_key: string;
    question_id: string;
    correct: number;
    at: number;
  }>;
  for (const row of attemptRows) {
    const key = `${row.course_key}::${row.question_id}`;
    const existing = attemptStats.get(key);
    if (!existing) {
      attemptStats.set(key, {
        count: 1,
        firstCorrect: row.correct === 1,
        latestCorrect: row.correct === 1,
        latestAt: row.at,
      });
    } else {
      existing.count += 1;
      existing.latestCorrect = row.correct === 1;
      existing.latestAt = row.at;
    }
  }

  const stateRows = db
    .prepare(
      `SELECT course_key, question_id, lesson_id, favorite, error_tags_json,
              due_at, streak, first_attempt_untraceable
       FROM question_states`,
    )
    .all() as Array<{
    course_key: string;
    question_id: string;
    lesson_id: string | null;
    favorite: number;
    error_tags_json: string | null;
    due_at: number | null;
    streak: number;
    first_attempt_untraceable: number;
  }>;

  return stateRows.map((row) => {
    const key = `${row.course_key}::${row.question_id}`;
    const stats = attemptStats.get(key);
    return {
      courseKey: row.course_key,
      questionId: row.question_id,
      lessonId: row.lesson_id,
      favorite: row.favorite === 1,
      errorTags: normalizeErrorTags(parseJsonStringArray(row.error_tags_json)),
      dueAt: row.due_at,
      isDue: row.due_at !== null && row.due_at <= now,
      streak: row.streak,
      attemptCount: stats?.count ?? 0,
      firstAttemptCorrect:
        row.first_attempt_untraceable === 1 ? null : (stats?.firstCorrect ?? null),
      latestAttemptCorrect: stats?.latestCorrect ?? null,
      latestAttemptAt: stats?.latestAt ?? null,
    };
  });
}

export function getPracticeLedgerSnapshot(
  db: DatabaseSync,
  now: number = Date.now(),
): PracticeLedgerSnapshot {
  const questions = loadAllQuestionLedgerItems(db, now);
  const runRows = db
    .prepare(
      `SELECT id, course_key, kind, chapter, size, correct, duration_ms, at
       FROM drill_runs
       ORDER BY at DESC
       LIMIT 50`,
    )
    .all() as Array<{
    id: string;
    course_key: string;
    kind: string;
    chapter: number | null;
    size: number;
    correct: number;
    duration_ms: number;
    at: number;
  }>;

  return {
    questions,
    recentRuns: runRows.map((row) => ({
      id: row.id,
      courseKey: row.course_key,
      kind: row.kind,
      chapter: row.chapter,
      size: row.size,
      correct: row.correct,
      durationMs: row.duration_ms,
      at: row.at,
    })),
  };
}

export function getNotebookSnapshot(
  db: DatabaseSync,
  now: number = Date.now(),
): NotebookSnapshot {
  const allQuestions = loadAllQuestionLedgerItems(db, now);
  const wrongQuestions = allQuestions
    .filter(
      (q) =>
        q.latestAttemptCorrect === false ||
        q.firstAttemptCorrect === false ||
        q.errorTags.length > 0 ||
        (q.dueAt !== null && q.streak === 0 && q.latestAttemptCorrect !== true),
    )
    .sort((a, b) => {
      // 优先展示当前到期 > 最近答错 > 有排期 > 时间新
      if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
      return (b.latestAttemptAt ?? 0) - (a.latestAttemptAt ?? 0);
    });

  const favorites = allQuestions
    .filter((q) => q.favorite)
    .sort((a, b) => (b.latestAttemptAt ?? 0) - (a.latestAttemptAt ?? 0));

  const noteRows = db
    .prepare(
      `SELECT course_key, target_id, lesson_id, note_text, updated_at
       FROM user_notes
       ORDER BY updated_at DESC`,
    )
    .all() as Array<{
    course_key: string;
    target_id: string;
    lesson_id: string | null;
    note_text: string;
    updated_at: number;
  }>;

  const bookmarkRows = db
    .prepare(
      `SELECT course_key, lesson_id, status, last_visited_at
       FROM lesson_progress
       WHERE bookmarked = 1
       ORDER BY COALESCE(last_visited_at, 0) DESC, lesson_id ASC`,
    )
    .all() as Array<{
    course_key: string;
    lesson_id: string;
    status: LessonStatus;
    last_visited_at: number | null;
  }>;

  return {
    wrongQuestions,
    favorites,
    notes: noteRows.map((row) => ({
      courseKey: row.course_key,
      targetId: row.target_id,
      lessonId: row.lesson_id,
      noteText: row.note_text,
      updatedAt: row.updated_at,
    })),
    bookmarks: bookmarkRows.map((row) => ({
      courseKey: row.course_key,
      lessonId: row.lesson_id,
      status: row.status,
      lastVisitedAt: row.last_visited_at,
    })),
  };
}

export interface LegacyStorageEntry {
  storageKey: string;
  rawJson: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 幂等无损导入旧 localStorage（kg:tutorial:v1:* 与 kg:tutorial-drill:v1:*）。
 * 已经登记在 migration_log 的 storageKey 不会重复写入。
 */
export function importLegacyLocalStorage(
  db: DatabaseSync,
  entries: readonly LegacyStorageEntry[],
  now: number = Date.now(),
): { migratedKeys: string[]; skippedKeys: string[]; importedItems: number } {
  const migratedKeys: string[] = [];
  const skippedKeys: string[] = [];
  let importedItems = 0;

  withTransaction(db, () => {
    const checkMigrated = db.prepare(
      `SELECT 1 FROM migration_log WHERE storage_key = ?`,
    );
    const markMigrated = db.prepare(
      `INSERT INTO migration_log (storage_key, migrated_at, item_count) VALUES (?, ?, ?)`,
    );

    for (const entry of entries) {
      if (checkMigrated.get(entry.storageKey)) {
        skippedKeys.push(entry.storageKey);
        continue;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(entry.rawJson);
      } catch {
        skippedKeys.push(entry.storageKey);
        continue;
      }
      if (!isRecord(parsed)) {
        skippedKeys.push(entry.storageKey);
        continue;
      }

      let count = 0;

      if (entry.storageKey.startsWith("kg:tutorial:v1:")) {
        const courseKey = entry.storageKey.slice("kg:tutorial:v1:".length);
        if (!courseKey || courseKey.endsWith(":ui")) {
          skippedKeys.push(entry.storageKey);
          continue;
        }

        const lastPageId =
          typeof parsed.lastPageId === "string" ? parsed.lastPageId : null;
        const lastVisitedAt =
          typeof parsed.lastVisitedAt === "number" &&
          Number.isFinite(parsed.lastVisitedAt)
            ? parsed.lastVisitedAt
            : null;
        if (lastPageId) {
          db.prepare(
            `INSERT INTO course_meta (course_key, last_lesson_id, last_visited_at)
             VALUES (?, ?, ?)
             ON CONFLICT(course_key) DO UPDATE SET
               last_lesson_id = COALESCE(course_meta.last_lesson_id, excluded.last_lesson_id),
               last_visited_at = COALESCE(course_meta.last_visited_at, excluded.last_visited_at)`,
          ).run(courseKey, lastPageId, lastVisitedAt);
          count += 1;
        }

        const bookmarks = new Set(
          Array.isArray(parsed.bookmarks)
            ? parsed.bookmarks.filter((x): x is string => typeof x === "string")
            : [],
        );
        const pages = isRecord(parsed.pages) ? parsed.pages : {};
        for (const pageId of new Set([...Object.keys(pages), ...bookmarks])) {
          const p = isRecord(pages[pageId]) ? pages[pageId] : null;
          const pct =
            p && typeof p.percent === "number" && Number.isFinite(p.percent)
              ? Math.min(100, Math.max(0, Math.round(p.percent)))
              : 0;
          const readAt =
            p && typeof p.readAt === "number" && Number.isFinite(p.readAt)
              ? p.readAt
              : null;
          const status: LessonStatus = pct >= 85 ? "methods_read" : "unstarted";
          const bookmarked = bookmarks.has(pageId) ? 1 : 0;
          db.prepare(
            `INSERT INTO lesson_progress (
               course_key, lesson_id, status, read_percent, bookmarked, last_visited_at, methods_read_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(course_key, lesson_id) DO UPDATE SET
               read_percent = MAX(lesson_progress.read_percent, excluded.read_percent),
               bookmarked = MAX(lesson_progress.bookmarked, excluded.bookmarked)`,
          ).run(
            courseKey,
            pageId,
            status,
            pct,
            bookmarked,
            readAt,
            status === "methods_read" ? readAt : null,
          );
          count += 1;
        }

        const answers = isRecord(parsed.answers) ? parsed.answers : {};
        const attempts = isRecord(parsed.attempts) ? parsed.attempts : {};
        const drafts = isRecord(parsed.drafts) ? parsed.drafts : {};
        const favorites = new Set(
          Array.isArray(parsed.favorites)
            ? parsed.favorites.filter((x): x is string => typeof x === "string")
            : [],
        );
        const errorTagsMap = isRecord(parsed.errorTags) ? parsed.errorTags : {};
        const untraceableMap = isRecord(parsed.firstAttemptUntraceable)
          ? parsed.firstAttemptUntraceable
          : {};

        const allQuestionIds = new Set([
          ...Object.keys(answers),
          ...Object.keys(attempts),
          ...Object.keys(drafts),
          ...favorites,
          ...Object.keys(errorTagsMap),
        ]);

        for (const qId of allQuestionIds) {
          const existingCount = (
            db
              .prepare(
                `SELECT COUNT(*) AS c FROM question_attempts WHERE course_key = ? AND question_id = ?`,
              )
              .get(courseKey, qId) as { c: number }
          ).c;

          const rawAttemptList = Array.isArray(attempts[qId])
            ? attempts[qId]
            : [];
          const normalizedAttempts: Array<{
            choice: string;
            correct: boolean;
            at: number;
            durationMs: number | null;
            attemptNo: number;
          }> = [];
          for (const rawItem of rawAttemptList) {
            if (!isRecord(rawItem)) continue;
            if (
              typeof rawItem.choice !== "string" ||
              typeof rawItem.correct !== "boolean"
            ) {
              continue;
            }
            const at =
              typeof rawItem.at === "number" && Number.isFinite(rawItem.at)
                ? rawItem.at
                : 0;
            const attemptNo =
              typeof rawItem.attempt === "number" &&
              Number.isInteger(rawItem.attempt)
                ? rawItem.attempt
                : normalizedAttempts.length + 1;
            const durationMs = clampDurationMs(
              typeof rawItem.durationMs === "number"
                ? rawItem.durationMs
                : undefined,
            );
            normalizedAttempts.push({
              choice: rawItem.choice,
              correct: rawItem.correct,
              at,
              durationMs,
              attemptNo,
            });
          }

          const ans = isRecord(answers[qId]) ? answers[qId] : null;
          if (
            normalizedAttempts.length === 0 &&
            ans &&
            typeof ans.choice === "string" &&
            typeof ans.correct === "boolean"
          ) {
            normalizedAttempts.push({
              choice: ans.choice,
              correct: ans.correct,
              at:
                typeof ans.at === "number" && Number.isFinite(ans.at)
                  ? ans.at
                  : now,
              durationMs: null,
              attemptNo: 1,
            });
          }

          let streak = 0;
          let dueAt: number | null = null;
          if (existingCount === 0 && normalizedAttempts.length > 0) {
            const insertAttempt = db.prepare(
              `INSERT INTO question_attempts (course_key, question_id, source, choice, correct, duration_ms, at)
               VALUES (?, ?, 'lesson', ?, ?, ?, ?)`,
            );
            for (const item of normalizedAttempts) {
              insertAttempt.run(
                courseKey,
                qId,
                item.choice,
                item.correct ? 1 : 0,
                item.durationMs,
                item.at,
              );
              const next = computeNextReviewSchedule(
                streak,
                dueAt,
                item.correct,
                item.at,
              );
              streak = next.streak;
              dueAt = next.dueAt;
            }
          }

          const isUntraceable =
            untraceableMap[qId] === true ||
            (normalizedAttempts[0] !== undefined &&
              normalizedAttempts[0].attemptNo > 1);

          const draft = isRecord(drafts[qId]) ? drafts[qId] : null;
          const draftChoice =
            draft && typeof draft.choice === "string" ? draft.choice : null;
          const draftExcluded =
            draft && Array.isArray(draft.excludedKeys)
              ? draft.excludedKeys.filter(
                  (x): x is string => typeof x === "string",
                )
              : [];
          const draftPayload =
            draft && typeof draft.payload === "string"
              ? draft.payload.slice(0, 4096)
              : null;
          const draftUpdatedAt =
            draft && typeof draft.updatedAt === "number" ? draft.updatedAt : null;

          const errEntry = isRecord(errorTagsMap[qId])
            ? errorTagsMap[qId]
            : null;
          const errTags =
            errEntry && Array.isArray(errEntry.tags)
              ? normalizeErrorTags(
                  errEntry.tags.filter(
                    (x): x is string => typeof x === "string",
                  ),
                )
              : [];
          const errUpdatedAt =
            errEntry && typeof errEntry.updatedAt === "number"
              ? errEntry.updatedAt
              : null;

          db.prepare(
            `INSERT INTO question_states (
               course_key, question_id,
               current_choice, current_correct, current_at,
               draft_choice, draft_excluded_json, draft_payload, draft_updated_at,
               favorite, error_tags_json, error_tags_updated_at,
               due_at, streak, first_attempt_untraceable
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(course_key, question_id) DO NOTHING`,
          ).run(
            courseKey,
            qId,
            ans && typeof ans.choice === "string" ? ans.choice : null,
            ans && typeof ans.correct === "boolean"
              ? ans.correct
                ? 1
                : 0
              : null,
            ans && typeof ans.at === "number" ? ans.at : null,
            draftChoice,
            draftExcluded.length > 0 ? JSON.stringify(draftExcluded) : null,
            draftPayload,
            draftUpdatedAt,
            favorites.has(qId) ? 1 : 0,
            errTags.length > 0 ? JSON.stringify(errTags) : null,
            errUpdatedAt,
            dueAt,
            streak,
            isUntraceable ? 1 : 0,
          );
          count += 1;
        }

        const notes = isRecord(parsed.notes) ? parsed.notes : {};
        for (const [targetId, rawNote] of Object.entries(notes)) {
          if (!isRecord(rawNote) || typeof rawNote.text !== "string") continue;
          if (rawNote.text.trim().length === 0) continue;
          const updatedAt =
            typeof rawNote.updatedAt === "number" &&
            Number.isFinite(rawNote.updatedAt)
              ? rawNote.updatedAt
              : now;
          db.prepare(
            `INSERT INTO user_notes (course_key, target_id, note_text, updated_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(course_key, target_id) DO NOTHING`,
          ).run(courseKey, targetId, rawNote.text, updatedAt);
          count += 1;
        }

        const annotations = isRecord(parsed.annotations)
          ? parsed.annotations
          : {};
        for (const [targetId, rawAnn] of Object.entries(annotations)) {
          if (!isRecord(rawAnn) || !Array.isArray(rawAnn.strokes)) continue;
          if (rawAnn.strokes.length === 0) continue;
          const updatedAt =
            typeof rawAnn.updatedAt === "number" &&
            Number.isFinite(rawAnn.updatedAt)
              ? rawAnn.updatedAt
              : now;
          const aspect =
            typeof rawAnn.aspect === "number" &&
            Number.isFinite(rawAnn.aspect) &&
            rawAnn.aspect > 0
              ? rawAnn.aspect
              : null;
          db.prepare(
            `INSERT INTO user_annotations (course_key, target_id, strokes_json, aspect, updated_at)
             VALUES (?, ?, ?, ?, ?)
             ON CONFLICT(course_key, target_id) DO NOTHING`,
          ).run(
            courseKey,
            targetId,
            JSON.stringify(rawAnn.strokes),
            aspect,
            updatedAt,
          );
          count += 1;
        }
      } else if (entry.storageKey.startsWith("kg:tutorial-drill:v1:")) {
        const courseKey = entry.storageKey.slice(
          "kg:tutorial-drill:v1:".length,
        );
        if (!courseKey) {
          skippedKeys.push(entry.storageKey);
          continue;
        }
        const runs = Array.isArray(parsed.runs) ? parsed.runs : [];
        for (const run of runs) {
          if (!isRecord(run) || typeof run.id !== "string") continue;
          if (
            typeof run.kind !== "string" ||
            typeof run.size !== "number" ||
            typeof run.correct !== "number" ||
            typeof run.durationMs !== "number" ||
            typeof run.at !== "number"
          ) {
            continue;
          }
          db.prepare(
            `INSERT INTO drill_runs (id, course_key, kind, chapter, size, correct, duration_ms, at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO NOTHING`,
          ).run(
            run.id,
            courseKey,
            run.kind,
            typeof run.chapter === "number" ? run.chapter : null,
            run.size,
            run.correct,
            run.durationMs,
            run.at,
          );
          count += 1;
        }
      } else {
        skippedKeys.push(entry.storageKey);
        continue;
      }

      markMigrated.run(entry.storageKey, now, count);
      migratedKeys.push(entry.storageKey);
      importedItems += count;
    }
  });

  return { migratedKeys, skippedKeys, importedItems };
}

export function listMigratedStorageKeys(db: DatabaseSync): string[] {
  const rows = db
    .prepare(`SELECT storage_key FROM migration_log ORDER BY storage_key ASC`)
    .all() as Array<{ storage_key: string }>;
  return rows.map((row) => row.storage_key);
}

export interface SuansuanRunRecord {
  id: string;
  mode: string;
  practiceMode: string;
  label: string;
  itemCount: number;
  answeredCount: number;
  correctCount: number;
  activeMs: number;
  at: number;
}

export interface SuansuanSummary {
  totalRuns: number;
  totalQuestions: number;
  totalCorrect: number;
  last7dRuns: number;
  last7dQuestions: number;
  last7dCorrect: number;
  lastRunAt: number | null;
}

export function recordSuansuanRun(
  db: DatabaseSync,
  input: SuansuanRunRecord,
): void {
  withTransaction(db, () => {
    db.prepare(
      `INSERT OR REPLACE INTO suansuan_runs (
         id, mode, practice_mode, label, item_count, answered_count, correct_count, active_ms, at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      input.id,
      input.mode,
      input.practiceMode,
      input.label,
      Math.max(0, Math.trunc(input.itemCount)),
      Math.max(0, Math.trunc(input.answeredCount)),
      Math.max(0, Math.trunc(input.correctCount)),
      Math.max(0, Math.round(input.activeMs)),
      Math.trunc(input.at),
    );
  });
}

export function getSuansuanSummary(
  db: DatabaseSync,
  nowMs: number = Date.now(),
): SuansuanSummary {
  if (!hasTable(db, "suansuan_runs")) {
    return {
      totalRuns: 0,
      totalQuestions: 0,
      totalCorrect: 0,
      last7dRuns: 0,
      last7dQuestions: 0,
      last7dCorrect: 0,
      lastRunAt: null,
    };
  }

  const sinceMs = nowMs - 7 * DAY_MS;
  const row = db
    .prepare(
      `SELECT COUNT(*) AS totalRuns,
              COALESCE(SUM(answered_count), 0) AS totalQuestions,
              COALESCE(SUM(correct_count), 0) AS totalCorrect,
              COALESCE(SUM(CASE WHEN at >= ? THEN 1 ELSE 0 END), 0) AS last7dRuns,
              COALESCE(SUM(CASE WHEN at >= ? THEN answered_count ELSE 0 END), 0) AS last7dQuestions,
              COALESCE(SUM(CASE WHEN at >= ? THEN correct_count ELSE 0 END), 0) AS last7dCorrect,
              MAX(at) AS lastRunAt
         FROM suansuan_runs`,
    )
    .get(sinceMs, sinceMs, sinceMs) as
    | {
        totalRuns: number;
        totalQuestions: number;
        totalCorrect: number;
        last7dRuns: number;
        last7dQuestions: number;
        last7dCorrect: number;
        lastRunAt: number | null;
      }
    | undefined;

  return {
    totalRuns: Number(row?.totalRuns ?? 0),
    totalQuestions: Number(row?.totalQuestions ?? 0),
    totalCorrect: Number(row?.totalCorrect ?? 0),
    last7dRuns: Number(row?.last7dRuns ?? 0),
    last7dQuestions: Number(row?.last7dQuestions ?? 0),
    last7dCorrect: Number(row?.last7dCorrect ?? 0),
    lastRunAt: row?.lastRunAt ?? null,
  };
}

function hasTable(db: DatabaseSync, tableName: string): boolean {
  const row = db
    .prepare("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name=?")
    .get(tableName) as { ok: number } | undefined;
  return Boolean(row);
}

export function exportAllLearningData(db: DatabaseSync): Record<string, unknown> {
  return {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    courseMeta: db.prepare(`SELECT * FROM course_meta`).all(),
    lessonProgress: db.prepare(`SELECT * FROM lesson_progress`).all(),
    questionStates: db.prepare(`SELECT * FROM question_states`).all(),
    questionAttempts: db.prepare(`SELECT * FROM question_attempts`).all(),
    userNotes: db.prepare(`SELECT * FROM user_notes`).all(),
    userAnnotations: db.prepare(`SELECT * FROM user_annotations`).all(),
    drillRuns: db.prepare(`SELECT * FROM drill_runs`).all(),
    suansuanRuns: hasTable(db, "suansuan_runs")
      ? db.prepare(`SELECT * FROM suansuan_runs`).all()
      : [],
  };
}

function asBackupRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asBackupString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function asBackupNullableString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asBackupNullableNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asBackupInt(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.trunc(value)
    : fallback;
}

export interface LearningBackupImportResult {
  imported: {
    courseMeta: number;
    lessonProgress: number;
    questionStates: number;
    questionAttempts: number;
    userNotes: number;
    userAnnotations: number;
    drillRuns: number;
    suansuanRuns: number;
  };
}

/**
 * 从 `exportAllLearningData()` 导出的 JSON 恢复本地学习数据。
 * 单事务幂等 upsert，历史答题记录按 (course_key, question_id, at, choice) 去重。
 */
export function importAllLearningData(
  db: DatabaseSync,
  rawPayload: unknown,
): LearningBackupImportResult {
  const payload = asBackupRecord(rawPayload);
  if (!payload) {
    throw new Error("备份文件必须是合法 JSON 对象");
  }
  const version = asBackupNullableNumber(payload.schemaVersion);
  if (version === null || version < 1) {
    throw new Error("备份文件缺少有效的 schemaVersion");
  }

  const imported = {
    courseMeta: 0,
    lessonProgress: 0,
    questionStates: 0,
    questionAttempts: 0,
    userNotes: 0,
    userAnnotations: 0,
    drillRuns: 0,
    suansuanRuns: 0,
  };

  withTransaction(db, () => {
    if (Array.isArray(payload.courseMeta)) {
      const stmt = db.prepare(
        `INSERT INTO course_meta (course_key, last_lesson_id, last_visited_at)
         VALUES (?, ?, ?)
         ON CONFLICT(course_key) DO UPDATE SET
           last_lesson_id = COALESCE(excluded.last_lesson_id, course_meta.last_lesson_id),
           last_visited_at = CASE
             WHEN excluded.last_visited_at IS NOT NULL
              AND (course_meta.last_visited_at IS NULL OR excluded.last_visited_at > course_meta.last_visited_at)
             THEN excluded.last_visited_at
             ELSE course_meta.last_visited_at
           END`,
      );
      for (const raw of payload.courseMeta) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const courseKey = asBackupString(row.course_key);
        if (!courseKey) continue;
        stmt.run(
          courseKey,
          asBackupNullableString(row.last_lesson_id),
          asBackupNullableNumber(row.last_visited_at),
        );
        imported.courseMeta += 1;
      }
    }

    if (Array.isArray(payload.lessonProgress)) {
      const stmt = db.prepare(
        `INSERT INTO lesson_progress (
           course_key, lesson_id, status, read_percent, bookmarked,
           last_visited_at, methods_read_at, mastered_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(course_key, lesson_id) DO UPDATE SET
           status = excluded.status,
           read_percent = MAX(lesson_progress.read_percent, excluded.read_percent),
           bookmarked = MAX(lesson_progress.bookmarked, excluded.bookmarked),
           last_visited_at = COALESCE(excluded.last_visited_at, lesson_progress.last_visited_at),
           methods_read_at = COALESCE(excluded.methods_read_at, lesson_progress.methods_read_at),
           mastered_at = COALESCE(excluded.mastered_at, lesson_progress.mastered_at)`,
      );
      for (const raw of payload.lessonProgress) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const courseKey = asBackupString(row.course_key);
        const lessonId = asBackupString(row.lesson_id);
        if (!courseKey || !lessonId) continue;
        const rawStatus = asBackupString(row.status);
        const status =
          rawStatus === "methods_read" || rawStatus === "mastered"
            ? rawStatus
            : "unstarted";
        stmt.run(
          courseKey,
          lessonId,
          status,
          asBackupInt(row.read_percent, 0),
          asBackupInt(row.bookmarked, 0) ? 1 : 0,
          asBackupNullableNumber(row.last_visited_at),
          asBackupNullableNumber(row.methods_read_at),
          asBackupNullableNumber(row.mastered_at),
        );
        imported.lessonProgress += 1;
      }
    }

    if (Array.isArray(payload.questionStates)) {
      const stmt = db.prepare(
        `INSERT INTO question_states (
           course_key, question_id, lesson_id, current_choice, current_correct,
           current_at, draft_choice, draft_excluded_json, draft_payload,
           draft_updated_at, favorite, error_tags_json, error_tags_updated_at,
           due_at, streak, first_attempt_untraceable
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(course_key, question_id) DO UPDATE SET
           lesson_id = COALESCE(excluded.lesson_id, question_states.lesson_id),
           current_choice = excluded.current_choice,
           current_correct = excluded.current_correct,
           current_at = excluded.current_at,
           draft_choice = excluded.draft_choice,
           draft_excluded_json = excluded.draft_excluded_json,
           draft_payload = excluded.draft_payload,
           draft_updated_at = excluded.draft_updated_at,
           favorite = excluded.favorite,
           error_tags_json = excluded.error_tags_json,
           error_tags_updated_at = excluded.error_tags_updated_at,
           due_at = excluded.due_at,
           streak = excluded.streak,
           first_attempt_untraceable = excluded.first_attempt_untraceable`,
      );
      for (const raw of payload.questionStates) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const courseKey = asBackupString(row.course_key);
        const questionId = asBackupString(row.question_id);
        if (!courseKey || !questionId) continue;
        stmt.run(
          courseKey,
          questionId,
          asBackupNullableString(row.lesson_id),
          asBackupNullableString(row.current_choice),
          asBackupNullableNumber(row.current_correct),
          asBackupNullableNumber(row.current_at),
          asBackupNullableString(row.draft_choice),
          asBackupNullableString(row.draft_excluded_json),
          asBackupNullableString(row.draft_payload),
          asBackupNullableNumber(row.draft_updated_at),
          asBackupInt(row.favorite, 0) ? 1 : 0,
          asBackupNullableString(row.error_tags_json),
          asBackupNullableNumber(row.error_tags_updated_at),
          asBackupNullableNumber(row.due_at),
          asBackupInt(row.streak, 0),
          asBackupInt(row.first_attempt_untraceable, 0) ? 1 : 0,
        );
        imported.questionStates += 1;
      }
    }

    if (Array.isArray(payload.questionAttempts)) {
      const checkStmt = db.prepare(
        `SELECT 1 AS hit FROM question_attempts
          WHERE course_key = ? AND question_id = ? AND at = ? AND choice = ?
          LIMIT 1`,
      );
      const insertStmt = db.prepare(
        `INSERT INTO question_attempts (
           course_key, question_id, lesson_id, source, choice, correct, duration_ms, at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const raw of payload.questionAttempts) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const courseKey = asBackupString(row.course_key);
        const questionId = asBackupString(row.question_id);
        const choice = asBackupString(row.choice);
        const at = asBackupNullableNumber(row.at);
        if (!courseKey || !questionId || !choice || at === null) continue;
        if (checkStmt.get(courseKey, questionId, at, choice)) continue;
        const rawSource = asBackupString(row.source);
        const source =
          rawSource === "practice" || rawSource === "drill" ? rawSource : "lesson";
        insertStmt.run(
          courseKey,
          questionId,
          asBackupNullableString(row.lesson_id),
          source,
          choice,
          asBackupInt(row.correct, 0) ? 1 : 0,
          asBackupNullableNumber(row.duration_ms),
          at,
        );
        imported.questionAttempts += 1;
      }
    }

    if (Array.isArray(payload.userNotes)) {
      const stmt = db.prepare(
        `INSERT INTO user_notes (course_key, target_id, lesson_id, note_text, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(course_key, target_id) DO UPDATE SET
           lesson_id = COALESCE(excluded.lesson_id, user_notes.lesson_id),
           note_text = excluded.note_text,
           updated_at = excluded.updated_at`,
      );
      for (const raw of payload.userNotes) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const courseKey = asBackupString(row.course_key);
        const targetId = asBackupString(row.target_id);
        const noteText =
          typeof row.note_text === "string" ? row.note_text : null;
        if (!courseKey || !targetId || noteText === null) continue;
        stmt.run(
          courseKey,
          targetId,
          asBackupNullableString(row.lesson_id),
          noteText,
          asBackupInt(row.updated_at, Date.now()),
        );
        imported.userNotes += 1;
      }
    }

    if (Array.isArray(payload.userAnnotations)) {
      const stmt = db.prepare(
        `INSERT INTO user_annotations (course_key, target_id, strokes_json, aspect, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(course_key, target_id) DO UPDATE SET
           strokes_json = excluded.strokes_json,
           aspect = excluded.aspect,
           updated_at = excluded.updated_at`,
      );
      for (const raw of payload.userAnnotations) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const courseKey = asBackupString(row.course_key);
        const targetId = asBackupString(row.target_id);
        const strokesJson =
          typeof row.strokes_json === "string" ? row.strokes_json : null;
        if (!courseKey || !targetId || strokesJson === null) continue;
        stmt.run(
          courseKey,
          targetId,
          strokesJson,
          asBackupNullableNumber(row.aspect),
          asBackupInt(row.updated_at, Date.now()),
        );
        imported.userAnnotations += 1;
      }
    }

    if (Array.isArray(payload.drillRuns)) {
      const stmt = db.prepare(
        `INSERT OR REPLACE INTO drill_runs (
           id, course_key, kind, chapter, size, correct, duration_ms, at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const raw of payload.drillRuns) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const id = asBackupString(row.id);
        const courseKey = asBackupString(row.course_key);
        const kind = asBackupString(row.kind);
        if (!id || !courseKey || !kind) continue;
        stmt.run(
          id,
          courseKey,
          kind,
          asBackupNullableNumber(row.chapter),
          asBackupInt(row.size, 0),
          asBackupInt(row.correct, 0),
          asBackupInt(row.duration_ms, 0),
          asBackupInt(row.at, Date.now()),
        );
        imported.drillRuns += 1;
      }
    }

    if (Array.isArray(payload.suansuanRuns) && hasTable(db, "suansuan_runs")) {
      const stmt = db.prepare(
        `INSERT OR REPLACE INTO suansuan_runs (
           id, mode, practice_mode, label, item_count, answered_count, correct_count, active_ms, at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const raw of payload.suansuanRuns) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const id = asBackupString(row.id);
        const mode = asBackupString(row.mode);
        const practiceMode = asBackupString(row.practice_mode);
        const label = asBackupString(row.label);
        if (!id || !mode || !practiceMode || !label) continue;
        stmt.run(
          id,
          mode,
          practiceMode,
          label,
          asBackupInt(row.item_count, 0),
          asBackupInt(row.answered_count, 0),
          asBackupInt(row.correct_count, 0),
          asBackupInt(row.active_ms, 0),
          asBackupInt(row.at, Date.now()),
        );
        imported.suansuanRuns += 1;
      }
    }
  });

  return { imported };
}
