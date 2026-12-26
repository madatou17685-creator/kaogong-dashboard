import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "./db.ts";
import {
  XINGCE_DOWNGRADE_ERROR_TAGS,
  downgradeCorrectQuestionToHard,
  getCourseSpeedBudgetSec,
  scheduleXingceFsrsReview,
} from "./fsrs.ts";
import {
  clampDurationMs,
  hasTable,
  normalizeErrorTags,
  type AttemptSource,
  type LearningErrorTag,
  type LessonStatus,
} from "./learning-common.ts";
import {
  parseJsonStringArray,
  type InteractiveBlockState,
  type LearningDrillRunRecord,
  type LearningNoteRecord,
  type QuestionAttemptScheduleResult,
} from "./learning-types.ts";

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
    allowDowngrade?: boolean;
    at?: number;
  },
): void {
  const at = input.at ?? Date.now();
  const status = input.status ?? "methods_read";
  const allowDowngrade = input.allowDowngrade === true;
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
      !allowDowngrade && existing && rank[existing.status] > rank[status]
        ? existing.status
        : status;
    const nextPct = allowDowngrade ? pct : Math.max(existing?.read_percent ?? 0, pct);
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
         methods_read_at = excluded.methods_read_at,
         mastered_at = excluded.mastered_at`,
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
    examDate?: string | null;
    speedBudgetSec?: number | null;
    errorTags?: readonly string[];
    /** 仅当调用方已开启外层 SQLite 事务时设为 true，避免嵌套 BEGIN */
    inTransaction?: boolean;
  },
): QuestionAttemptScheduleResult {
  const at = input.at ?? Date.now();
  const source = input.source ?? "lesson";
  const durationMs = clampDurationMs(input.durationMs);
  let schedule: QuestionAttemptScheduleResult = {
    streak: 0,
    dueAt: null,
    lapses: 0,
    leech: false,
    stabilityDays: null,
    difficulty: null,
    fsrsState: null,
    intervalDays: null,
    rating: input.correct ? "good" : "again",
    graduated: false,
    examClamped: false,
  };

  const runBody = () => {
    const existing = db
      .prepare(
        `SELECT streak, due_at, lesson_id, current_at, error_tags_json,
                fsrs_state_json, lapses, leech
         FROM question_states WHERE course_key = ? AND question_id = ?`,
      )
      .get(input.courseKey, input.questionId) as
      | {
          streak: number;
          due_at: number | null;
          lesson_id: string | null;
          current_at: number | null;
          error_tags_json: string | null;
          fsrs_state_json: string | null;
          lapses: number;
          leech: number;
        }
      | undefined;

    const latestAttemptRow = db
      .prepare(
        `SELECT MAX(at) AS latest_at FROM question_attempts
         WHERE course_key = ? AND question_id = ?`,
      )
      .get(input.courseKey, input.questionId) as
      | { latest_at: number | null }
      | undefined;

    const prevLastReviewAt =
      latestAttemptRow?.latest_at ?? existing?.current_at ?? null;
    const speedBudgetSec =
      input.speedBudgetSec ?? getCourseSpeedBudgetSec(input.courseKey);

    const fsrsResult = scheduleXingceFsrsReview({
      prevStreak: existing?.streak ?? 0,
      prevDueAt: existing?.due_at ?? null,
      prevFsrsStateJson: existing?.fsrs_state_json ?? null,
      prevLapses: existing?.lapses ?? 0,
      prevLeech: existing?.leech === 1,
      prevLastReviewAt,
      correct: input.correct,
      choice: input.choice,
      durationMs,
      speedBudgetSec,
      // 答对时仅采用本次显式传入的标签，避免历史错题旧标签永久锁死 Hard 无法恢复
      errorTags: input.correct
        ? (input.errorTags ?? [])
        : normalizeErrorTags([
            ...parseJsonStringArray(existing?.error_tags_json ?? null),
            ...(input.errorTags ?? []),
          ]),
      examDate: input.examDate,
      at,
    });

    schedule = {
      streak: fsrsResult.streak,
      dueAt: fsrsResult.dueAt,
      lapses: fsrsResult.lapses,
      leech: fsrsResult.leech,
      stabilityDays: fsrsResult.stabilityDays,
      difficulty: fsrsResult.difficulty,
      fsrsState: fsrsResult.fsrsState,
      intervalDays: fsrsResult.intervalDays,
      rating: fsrsResult.rating,
      graduated: fsrsResult.graduated,
      examClamped: fsrsResult.examClamped,
    };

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
         due_at, streak, fsrs_state_json, lapses, leech
       ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?, ?, ?, ?)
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
         streak = excluded.streak,
         fsrs_state_json = excluded.fsrs_state_json,
         lapses = excluded.lapses,
         leech = excluded.leech`,
    ).run(
      input.courseKey,
      input.questionId,
      input.lessonId ?? null,
      input.choice,
      input.correct ? 1 : 0,
      at,
      fsrsResult.dueAt,
      fsrsResult.streak,
      fsrsResult.fsrsStateJson,
      fsrsResult.lapses,
      fsrsResult.leech ? 1 : 0,
    );
  };

  if (input.inTransaction) {
    runBody();
  } else {
    withTransaction(db, runBody);
  }

  return schedule;
}

/**
 * 题型秒判答题记录：写入 question_attempts(source='drill')，
 * 判错时加入复习队列（FSRS Again -> +24h, streak = 0, lapses + 1），但不覆盖普通做题盲测态 current_choice。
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
    examDate?: string | null;
    speedBudgetSec?: number | null;
  },
): QuestionAttemptScheduleResult {
  const at = input.at ?? Date.now();
  const durationMs = clampDurationMs(input.durationMs);
  let schedule: QuestionAttemptScheduleResult = {
    streak: 0,
    dueAt: null,
    lapses: 0,
    leech: false,
    stabilityDays: null,
    difficulty: null,
    fsrsState: null,
    intervalDays: null,
    rating: input.correct ? "good" : "again",
    graduated: false,
    examClamped: false,
  };

  withTransaction(db, () => {
    const existing = db
      .prepare(
        `SELECT streak, due_at, lesson_id, current_at, fsrs_state_json, lapses, leech
         FROM question_states WHERE course_key = ? AND question_id = ?`,
      )
      .get(input.courseKey, input.questionId) as
      | {
          streak: number;
          due_at: number | null;
          lesson_id: string | null;
          current_at: number | null;
          fsrs_state_json: string | null;
          lapses: number;
          leech: number;
        }
      | undefined;

    const latestAttemptRow = db
      .prepare(
        `SELECT MAX(at) AS latest_at FROM question_attempts
         WHERE course_key = ? AND question_id = ?`,
      )
      .get(input.courseKey, input.questionId) as
      | { latest_at: number | null }
      | undefined;

    const fsrsResult = scheduleXingceFsrsReview({
      prevStreak: existing?.streak ?? 0,
      prevDueAt: existing?.due_at ?? null,
      prevFsrsStateJson: existing?.fsrs_state_json ?? null,
      prevLapses: existing?.lapses ?? 0,
      prevLeech: existing?.leech === 1,
      prevLastReviewAt:
        latestAttemptRow?.latest_at ?? existing?.current_at ?? null,
      correct: input.correct,
      choice: input.choice,
      durationMs,
      speedBudgetSec: input.speedBudgetSec ?? 30,
      examDate: input.examDate,
      at,
    });

    schedule = {
      streak: fsrsResult.streak,
      dueAt: fsrsResult.dueAt,
      lapses: fsrsResult.lapses,
      leech: fsrsResult.leech,
      stabilityDays: fsrsResult.stabilityDays,
      difficulty: fsrsResult.difficulty,
      fsrsState: fsrsResult.fsrsState,
      intervalDays: fsrsResult.intervalDays,
      rating: fsrsResult.rating,
      graduated: fsrsResult.graduated,
      examClamped: fsrsResult.examClamped,
    };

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

    if (
      !input.correct ||
      existing?.due_at !== null ||
      (existing?.streak ?? 0) > 0 ||
      fsrsResult.dueAt !== null
    ) {
      db.prepare(
        `INSERT INTO question_states (
           course_key, question_id, lesson_id,
           due_at, streak, fsrs_state_json, lapses, leech
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(course_key, question_id) DO UPDATE SET
           lesson_id = COALESCE(excluded.lesson_id, question_states.lesson_id),
           due_at = excluded.due_at,
           streak = excluded.streak,
           fsrs_state_json = excluded.fsrs_state_json,
           lapses = excluded.lapses,
           leech = excluded.leech`,
      ).run(
        input.courseKey,
        input.questionId,
        input.lessonId ?? null,
        fsrsResult.dueAt,
        fsrsResult.streak,
        fsrsResult.fsrsStateJson,
        fsrsResult.lapses,
        fsrsResult.leech ? 1 : 0,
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

export function setQuestionErrorTagsWithSchedule(
  db: DatabaseSync,
  input: {
    courseKey: string;
    questionId: string;
    tags: readonly string[];
    at?: number;
    examDate?: string | null;
  },
): { tags: LearningErrorTag[]; schedule: QuestionAttemptScheduleResult | null } {
  const at = input.at ?? Date.now();
  const normalized = normalizeErrorTags(input.tags);
  let schedule: QuestionAttemptScheduleResult | null = null;

  withTransaction(db, () => {
    const existing = db
      .prepare(
        `SELECT current_correct, current_at, error_tags_json,
                streak, due_at, fsrs_state_json, lapses, leech
         FROM question_states
         WHERE course_key = ? AND question_id = ?`,
      )
      .get(input.courseKey, input.questionId) as
      | {
          current_correct: number | null;
          current_at: number | null;
          error_tags_json: string | null;
          streak: number;
          due_at: number | null;
          fsrs_state_json: string | null;
          lapses: number;
          leech: number;
        }
      | undefined;

    const prevTags = new Set(
      normalizeErrorTags(parseJsonStringArray(existing?.error_tags_json ?? null)),
    );
    const addedDowngradeTag = normalized.some(
      (tag) => !prevTags.has(tag) && XINGCE_DOWNGRADE_ERROR_TAGS.has(tag),
    );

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

    if (existing?.current_correct === 1 && addedDowngradeTag) {
      const fsrsResult = downgradeCorrectQuestionToHard({
        prevStreak: existing.streak,
        prevDueAt: existing.due_at,
        prevFsrsStateJson: existing.fsrs_state_json,
        prevLapses: existing.lapses,
        prevLeech: existing.leech === 1,
        prevLastReviewAt: existing.current_at,
        examDate: input.examDate,
        at,
      });

      db.prepare(
        `UPDATE question_states
         SET due_at = ?,
             streak = ?,
             fsrs_state_json = ?,
             lapses = ?,
             leech = ?
         WHERE course_key = ? AND question_id = ?`,
      ).run(
        fsrsResult.dueAt,
        fsrsResult.streak,
        fsrsResult.fsrsStateJson,
        fsrsResult.lapses,
        fsrsResult.leech ? 1 : 0,
        input.courseKey,
        input.questionId,
      );

      schedule = {
        streak: fsrsResult.streak,
        dueAt: fsrsResult.dueAt,
        lapses: fsrsResult.lapses,
        leech: fsrsResult.leech,
        stabilityDays: fsrsResult.stabilityDays,
        difficulty: fsrsResult.difficulty,
        fsrsState: fsrsResult.fsrsState,
        intervalDays: fsrsResult.intervalDays,
        rating: fsrsResult.rating,
        graduated: fsrsResult.graduated,
        examClamped: fsrsResult.examClamped,
      };
    }
  });

  return { tags: normalized, schedule };
}

export function setQuestionErrorTags(
  db: DatabaseSync,
  input: {
    courseKey: string;
    questionId: string;
    tags: readonly string[];
    at?: number;
    examDate?: string | null;
  },
): LearningErrorTag[] {
  return setQuestionErrorTagsWithSchedule(db, input).tags;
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
  let parsed: unknown;
  try {
    parsed = JSON.parse(input.strokesJson);
  } catch {
    throw new Error("strokesJson 必须为合法 JSON 数组");
  }
  if (!Array.isArray(parsed)) {
    throw new Error("strokesJson 必须为合法 JSON 数组");
  }
  const isEmpty = parsed.length === 0;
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
