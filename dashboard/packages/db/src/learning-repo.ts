import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "./db.ts";
import {
  LEARNING_DAY_MS as DAY_MS,
  LEARNING_ERROR_TAGS,
  LEARNING_MAX_DURATION_MS,
  LEARNING_REVIEW_INTERVAL_DAYS,
  clampDurationMs,
  computeNextReviewSchedule,
  hasTable,
  normalizeErrorTags,
  type AttemptSource,
  type LearningErrorTag,
  type LessonStatus,
} from "./learning-common.ts";
import {
  importLegacyLocalStorage,
  listMigratedStorageKeys,
  type LegacyStorageEntry,
} from "./learning-legacy.ts";
import {
  exportAllLearningData,
  importAllLearningData,
  type LearningBackupImportResult,
} from "./learning-backup.ts";

export {
  LEARNING_ERROR_TAGS,
  LEARNING_MAX_DURATION_MS,
  LEARNING_REVIEW_INTERVAL_DAYS,
  computeNextReviewSchedule,
  exportAllLearningData,
  importAllLearningData,
  importLegacyLocalStorage,
  listMigratedStorageKeys,
  type AttemptSource,
  type LearningBackupImportResult,
  type LearningErrorTag,
  type LegacyStorageEntry,
  type LessonStatus,
};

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

export interface InteractiveBlockState {
  courseKey: string;
  blockId: string;
  lessonId: string | null;
  choice: string;
  correct: boolean;
  payloadJson: string | null;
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
  interactiveBlocks: Record<string, InteractiveBlockState>;
}

export function emptyCourseLearningSnapshot(
  courseKey: string,
): CourseLearningSnapshot {
  return {
    courseKey,
    lastLessonId: null,
    lastVisitedAt: null,
    lessons: {},
    questions: {},
    notes: {},
    annotations: {},
    drillRuns: [],
    interactiveBlocks: {},
  };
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

/**
 * 题型秒判答题记录：写入 question_attempts(source='drill')，
 * 判错时加入复习队列（due_at = +24h, streak = 0），但不覆盖普通做题盲测态 current_choice。
 */
export function recordRecognitionAttempt(
  db: DatabaseSync,
  input: {
    courseKey: string;
    questionId: string;
    lessonId?: string | null;
    choice: string;
    correct: boolean;
    durationMs?: number | null;
    at?: number;
  },
): { streak: number; dueAt: number | null } {
  const at = input.at ?? Date.now();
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
       ) VALUES (?, ?, ?, 'drill', ?, ?, ?, ?)`,
    ).run(
      input.courseKey,
      input.questionId,
      input.lessonId ?? existing?.lesson_id ?? null,
      input.choice,
      input.correct ? 1 : 0,
      durationMs,
      at,
    );

    if (!input.correct || existing?.due_at !== null || (existing?.streak ?? 0) > 0) {
      db.prepare(
        `INSERT INTO question_states (
           course_key, question_id, lesson_id, due_at, streak
         ) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(course_key, question_id) DO UPDATE SET
           lesson_id = COALESCE(excluded.lesson_id, question_states.lesson_id),
           due_at = excluded.due_at,
           streak = excluded.streak`,
      ).run(
        input.courseKey,
        input.questionId,
        input.lessonId ?? null,
        schedule.dueAt,
        schedule.streak,
      );
    }
  });

  return schedule;
}

export function saveInteractiveBlockState(
  db: DatabaseSync,
  input: {
    courseKey: string;
    blockId: string;
    lessonId?: string | null;
    choice: string;
    correct: boolean;
    payloadJson?: string | null;
    at?: number;
  },
): InteractiveBlockState {
  const at = input.at ?? Date.now();
  const payloadJson =
    typeof input.payloadJson === "string" && input.payloadJson.length > 0
      ? input.payloadJson
      : null;
  withTransaction(db, () => {
    db.prepare(
      `INSERT INTO interactive_block_states (
         course_key, block_id, lesson_id, choice, correct, payload_json, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(course_key, block_id) DO UPDATE SET
         lesson_id = COALESCE(excluded.lesson_id, interactive_block_states.lesson_id),
         choice = excluded.choice,
         correct = excluded.correct,
         payload_json = excluded.payload_json,
         updated_at = excluded.updated_at`,
    ).run(
      input.courseKey,
      input.blockId,
      input.lessonId ?? null,
      input.choice,
      input.correct ? 1 : 0,
      payloadJson,
      at,
    );
  });
  return {
    courseKey: input.courseKey,
    blockId: input.blockId,
    lessonId: input.lessonId ?? null,
    choice: input.choice,
    correct: input.correct,
    payloadJson,
    updatedAt: at,
  };
}

export function clearInteractiveBlockStates(
  db: DatabaseSync,
  input: { courseKey: string; blockIds: readonly string[] },
): void {
  if (input.blockIds.length === 0) return;
  if (!hasTable(db, "interactive_block_states")) return;
  withTransaction(db, () => {
    const stmt = db.prepare(
      `DELETE FROM interactive_block_states WHERE course_key = ? AND block_id = ?`,
    );
    for (const blockId of input.blockIds) {
      stmt.run(input.courseKey, blockId);
    }
  });
}

export function listUserNotesByCourse(
  db: DatabaseSync,
  courseKey: string,
): LearningNoteRecord[] {
  const rows = db
    .prepare(
      `SELECT course_key, target_id, lesson_id, note_text, updated_at
       FROM user_notes
       WHERE course_key = ?
       ORDER BY updated_at DESC`,
    )
    .all(courseKey) as Array<{
    course_key: string;
    target_id: string;
    lesson_id: string | null;
    note_text: string;
    updated_at: number;
  }>;
  return rows.map((row) => ({
    courseKey: row.course_key,
    targetId: row.target_id,
    lessonId: row.lesson_id,
    noteText: row.note_text,
    updatedAt: row.updated_at,
  }));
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
  options?: { annotationTargetIds?: readonly string[] },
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
  const targetFilter = options?.annotationTargetIds
    ? [...new Set(options.annotationTargetIds.filter((id) => id.length > 0))]
    : null;
  if (targetFilter === null || targetFilter.length > 0) {
    const annSql =
      targetFilter === null
        ? `SELECT course_key, target_id, strokes_json, aspect, updated_at
           FROM user_annotations WHERE course_key = ?`
        : `SELECT course_key, target_id, strokes_json, aspect, updated_at
           FROM user_annotations WHERE course_key = ? AND target_id IN (${targetFilter.map(() => "?").join(", ")})`;
    const annRows = (
      targetFilter === null
        ? db.prepare(annSql).all(courseKey)
        : db.prepare(annSql).all(courseKey, ...targetFilter)
    ) as Array<{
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

  const interactiveBlocks: Record<string, InteractiveBlockState> = {};
  if (hasTable(db, "interactive_block_states")) {
    const blockRows = db
      .prepare(
        `SELECT course_key, block_id, lesson_id, choice, correct, payload_json, updated_at
         FROM interactive_block_states WHERE course_key = ?`,
      )
      .all(courseKey) as Array<{
      course_key: string;
      block_id: string;
      lesson_id: string | null;
      choice: string;
      correct: number;
      payload_json: string | null;
      updated_at: number;
    }>;
    for (const row of blockRows) {
      interactiveBlocks[row.block_id] = {
        courseKey: row.course_key,
        blockId: row.block_id,
        lessonId: row.lesson_id,
        choice: row.choice,
        correct: row.correct === 1,
        payloadJson: row.payload_json,
        updatedAt: row.updated_at,
      };
    }
  }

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
    interactiveBlocks,
  };
}

export interface CourseQueryFilterOptions {
  now?: number;
  excludeCourseKeys?: readonly string[];
  validQuestionIdsByCourse?: ReadonlyMap<string, ReadonlySet<string>>;
}

function isAllowedQuestion(
  courseKey: string,
  questionId: string,
  validByCourse?: ReadonlyMap<string, ReadonlySet<string>>,
): boolean {
  if (!validByCourse) return true;
  const set = validByCourse.get(courseKey);
  return set ? set.has(questionId) : false;
}

export function getAllCourseSummaries(
  db: DatabaseSync,
  nowOrOptions: number | CourseQueryFilterOptions = Date.now(),
): Record<string, CourseLearningSummary> {
  const opts =
    typeof nowOrOptions === "number" ? { now: nowOrOptions } : nowOrOptions;
  const now = opts.now ?? Date.now();
  const excluded = new Set(opts.excludeCourseKeys ?? []);
  const validByCourse = opts.validQuestionIdsByCourse;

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
    if (excluded.has(row.course_key)) continue;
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
    if (excluded.has(row.course_key)) continue;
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
    if (excluded.has(row.course_key)) continue;
    if (!isAllowedQuestion(row.course_key, row.question_id, validByCourse)) {
      continue;
    }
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
    if (excluded.has(row.course_key)) continue;
    if (!isAllowedQuestion(row.course_key, row.question_id, validByCourse)) {
      continue;
    }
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
    if (excluded.has(row.course_key)) continue;
    ensure(row.course_key).notesCount = row.cnt;
  }

  return Object.fromEntries(summaries);
}

export function getDueReviewQueue(
  db: DatabaseSync,
  options: {
    courseKey?: string;
    now?: number;
    includeScheduled?: boolean;
    excludeCourseKeys?: readonly string[];
    validQuestionIdsByCourse?: ReadonlyMap<string, ReadonlySet<string>>;
  } = {},
): DueReviewItem[] {
  const now = options.now ?? Date.now();
  const excluded = new Set(options.excludeCourseKeys ?? []);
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

  return rows
    .filter(
      (row) =>
        !excluded.has(row.course_key) &&
        isAllowedQuestion(
          row.course_key,
          row.question_id,
          options.validQuestionIdsByCourse,
        ),
    )
    .map((row) => ({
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

export function getSuansuanStateJson(
  db: DatabaseSync,
  key = "v1",
): { valueJson: string; updatedAt: number } | null {
  if (!hasTable(db, "suansuan_state")) return null;
  const row = db
    .prepare(
      `SELECT value_json, updated_at FROM suansuan_state WHERE key = ? LIMIT 1`,
    )
    .get(key) as { value_json: string; updated_at: number } | undefined;
  if (!row) return null;
  return {
    valueJson: String(row.value_json),
    updatedAt: Number(row.updated_at),
  };
}

export function saveSuansuanStateJson(
  db: DatabaseSync,
  valueJson: string,
  at: number = Date.now(),
  key = "v1",
): { updatedAt: number } {
  const updatedAt = Math.trunc(at);
  withTransaction(db, () => {
    db.prepare(
      `INSERT INTO suansuan_state (key, value_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value_json = excluded.value_json,
         updated_at = excluded.updated_at`,
    ).run(key, valueJson, updatedAt);
  });
  return { updatedAt };
}
