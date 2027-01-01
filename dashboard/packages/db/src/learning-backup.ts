import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "./db.ts";
import { getExamPreset } from "./exam-presets-pure.ts";
import { parseFsrsCardJson } from "./fsrs.ts";
import { hasTable } from "./learning-common.ts";
import { LEARNING_SCHEMA_VERSION } from "./learning-schema.ts";
import { isValidExamDate } from "./queries/blueprint-edit.ts";

function exportTableIfPresent(db: DatabaseSync, tableName: string): unknown[] {
  if (!hasTable(db, tableName)) return [];
  return db.prepare(`SELECT * FROM ${tableName}`).all();
}

export function exportAllLearningData(db: DatabaseSync): Record<string, unknown> {
  return {
    schemaVersion: 3,
    dbSchemaVersion: LEARNING_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    courseMeta: db.prepare(`SELECT * FROM course_meta`).all(),
    lessonProgress: db.prepare(`SELECT * FROM lesson_progress`).all(),
    questionStates: db.prepare(`SELECT * FROM question_states`).all(),
    questionAttempts: db.prepare(`SELECT * FROM question_attempts`).all(),
    userNotes: db.prepare(`SELECT * FROM user_notes`).all(),
    userAnnotations: db.prepare(`SELECT * FROM user_annotations`).all(),
    drillRuns: db.prepare(`SELECT * FROM drill_runs`).all(),
    suansuanRuns: exportTableIfPresent(db, "suansuan_runs"),
    suansuanState: exportTableIfPresent(db, "suansuan_state"),
    shenlunAttempts: exportTableIfPresent(db, "shenlun_attempts"),
    shenlunReviews: exportTableIfPresent(db, "shenlun_reviews"),
    shenlunAiFeedback: exportTableIfPresent(db, "shenlun_ai_feedback"),
    shenlunAnnotations: exportTableIfPresent(db, "shenlun_annotations"),
    shenlunPaperSessions: exportTableIfPresent(db, "shenlun_paper_sessions"),
    shenlunPrefs: exportTableIfPresent(db, "shenlun_prefs"),
    shenlunEssayWork: exportTableIfPresent(db, "shenlun_essay_work"),
    shenlunEssayAssets: exportTableIfPresent(db, "shenlun_essay_assets"),
    shenlunSmallWork: exportTableIfPresent(db, "shenlun_small_work"),
    shenlunMicroDrills: exportTableIfPresent(db, "shenlun_micro_drills"),
    interactiveBlockStates: exportTableIfPresent(db, "interactive_block_states"),
    qbankSessions: exportTableIfPresent(db, "qbank_sessions"),
    userExamPrefs: exportTableIfPresent(db, "user_exam_prefs"),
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
    suansuanState: number;
    shenlunAttempts: number;
    shenlunReviews: number;
    shenlunAiFeedback: number;
    shenlunAnnotations: number;
    shenlunPaperSessions: number;
    shenlunPrefs: number;
    shenlunEssayWork: number;
    shenlunEssayAssets: number;
    shenlunSmallWork: number;
    shenlunMicroDrills: number;
    interactiveBlockStates: number;
    qbankSessions: number;
    userExamPrefs: number;
  };
}

const VALID_SHENLUN_ATTEMPT_MODES = new Set([
  "draft",
  "initial",
  "revision",
  "retest",
]);
const VALID_SHENLUN_REVIEW_KINDS = new Set(["point", "essay_criterion"]);
const VALID_SHENLUN_REVIEW_STATUSES = new Set([
  "covered",
  "partial",
  "missed",
  "strong",
  "adequate",
  "needs-work",
]);
const VALID_SHENLUN_ANNOTATION_TAGS = new Set([
  "problem",
  "cause",
  "measure",
  "effect",
  "quote",
]);
const VALID_SHENLUN_MICRO_DRILL_SKILLS = new Set([
  "trap-hunt",
  "compress",
  "grouping",
  "gongwen-format",
]);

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
    suansuanState: 0,
    shenlunAttempts: 0,
    shenlunReviews: 0,
    shenlunAiFeedback: 0,
    shenlunAnnotations: 0,
    shenlunPaperSessions: 0,
    shenlunPrefs: 0,
    shenlunEssayWork: 0,
    shenlunEssayAssets: 0,
    shenlunSmallWork: 0,
    shenlunMicroDrills: 0,
    interactiveBlockStates: 0,
    qbankSessions: 0,
    userExamPrefs: 0,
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
           status = CASE
             WHEN lesson_progress.status = 'mastered' OR excluded.status = 'mastered' THEN 'mastered'
             WHEN lesson_progress.status = 'methods_read' OR excluded.status = 'methods_read' THEN 'methods_read'
             ELSE 'unstarted'
           END,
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
           due_at, streak, first_attempt_untraceable,
           fsrs_state_json, lapses, leech
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
           first_attempt_untraceable = excluded.first_attempt_untraceable,
           fsrs_state_json = excluded.fsrs_state_json,
           lapses = excluded.lapses,
           leech = excluded.leech`,
      );
      for (const raw of payload.questionStates) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const courseKey = asBackupString(row.course_key);
        const questionId = asBackupString(row.question_id);
        if (!courseKey || !questionId) continue;
        const rawFsrs = asBackupNullableString(row.fsrs_state_json);
        const validFsrs =
          rawFsrs !== null && parseFsrsCardJson(rawFsrs) !== null
            ? rawFsrs
            : null;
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
          validFsrs,
          Math.max(0, asBackupInt(row.lapses, 0)),
          asBackupInt(row.leech, 0) ? 1 : 0,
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

    if (Array.isArray(payload.suansuanState) && hasTable(db, "suansuan_state")) {
      const stmt = db.prepare(
        `INSERT INTO suansuan_state (key, value_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           value_json = excluded.value_json,
           updated_at = excluded.updated_at`,
      );
      for (const raw of payload.suansuanState) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const key = asBackupString(row.key);
        const valueJson =
          typeof row.value_json === "string" ? row.value_json : null;
        if (!key || valueJson === null) continue;
        stmt.run(key, valueJson, asBackupInt(row.updated_at, Date.now()));
        imported.suansuanState += 1;
      }
    }

    if (
      Array.isArray(payload.shenlunAttempts) &&
      hasTable(db, "shenlun_attempts")
    ) {
      // 严禁用 INSERT OR REPLACE：shenlun_reviews 外键带 ON DELETE CASCADE
      const stmt = db.prepare(
        `INSERT INTO shenlun_attempts (
           id, question_key, paper_id, paper_session_id, mode, input_medium,
           answer_text, char_count, grid_cells, elapsed_sec, scaffold_json,
           question_hash, rubric_version, created_at, updated_at, submitted_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           question_key = excluded.question_key,
           paper_id = excluded.paper_id,
           paper_session_id = excluded.paper_session_id,
           mode = excluded.mode,
           input_medium = excluded.input_medium,
           answer_text = excluded.answer_text,
           char_count = excluded.char_count,
           grid_cells = excluded.grid_cells,
           elapsed_sec = excluded.elapsed_sec,
           scaffold_json = excluded.scaffold_json,
           question_hash = excluded.question_hash,
           rubric_version = excluded.rubric_version,
           updated_at = excluded.updated_at,
           submitted_at = excluded.submitted_at`,
      );
      for (const raw of payload.shenlunAttempts) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const id = asBackupString(row.id);
        const questionKey = asBackupString(row.question_key);
        const paperId = asBackupString(row.paper_id);
        const rawMode = asBackupString(row.mode);
        if (
          !id ||
          !questionKey ||
          !paperId ||
          !rawMode ||
          !VALID_SHENLUN_ATTEMPT_MODES.has(rawMode)
        ) {
          continue;
        }
        const inputMedium =
          row.input_medium === "paper" ? "paper" : "keyboard";
        const answerText =
          typeof row.answer_text === "string" ? row.answer_text : "";
        const now = Date.now();
        stmt.run(
          id,
          questionKey,
          paperId,
          asBackupNullableString(row.paper_session_id),
          rawMode,
          inputMedium,
          answerText,
          asBackupInt(row.char_count, 0),
          asBackupInt(row.grid_cells, 0),
          asBackupInt(row.elapsed_sec, 0),
          asBackupNullableString(row.scaffold_json),
          asBackupNullableString(row.question_hash),
          asBackupNullableString(row.rubric_version),
          asBackupInt(row.created_at, now),
          asBackupInt(row.updated_at, now),
          asBackupNullableNumber(row.submitted_at),
        );
        imported.shenlunAttempts += 1;
      }
    }

    if (
      Array.isArray(payload.shenlunReviews) &&
      hasTable(db, "shenlun_reviews")
    ) {
      const hasAttemptStmt = db.prepare(
        `SELECT 1 AS hit FROM shenlun_attempts WHERE id = ? LIMIT 1`,
      );
      const stmt = db.prepare(
        `INSERT INTO shenlun_reviews (
           attempt_id, question_key, item_kind, item_id, status,
           error_causes_json, matched_quote, note, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(attempt_id, item_kind, item_id) DO UPDATE SET
           question_key = excluded.question_key,
           status = excluded.status,
           error_causes_json = excluded.error_causes_json,
           matched_quote = excluded.matched_quote,
           note = excluded.note,
           updated_at = excluded.updated_at`,
      );
      for (const raw of payload.shenlunReviews) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const attemptId = asBackupString(row.attempt_id);
        const questionKey = asBackupString(row.question_key);
        const itemKind = asBackupString(row.item_kind);
        const itemId = asBackupString(row.item_id);
        const status = asBackupString(row.status);
        if (
          !attemptId ||
          !questionKey ||
          !itemKind ||
          !itemId ||
          !status ||
          !VALID_SHENLUN_REVIEW_KINDS.has(itemKind) ||
          !VALID_SHENLUN_REVIEW_STATUSES.has(status)
        ) {
          continue;
        }
        if (!hasAttemptStmt.get(attemptId)) continue;
        stmt.run(
          attemptId,
          questionKey,
          itemKind,
          itemId,
          status,
          asBackupNullableString(row.error_causes_json),
          asBackupNullableString(row.matched_quote),
          asBackupNullableString(row.note),
          asBackupInt(row.updated_at, Date.now()),
        );
        imported.shenlunReviews += 1;
      }
    }

    if (
      Array.isArray(payload.shenlunAiFeedback) &&
      hasTable(db, "shenlun_ai_feedback")
    ) {
      const hasAttemptStmt = db.prepare(
        `SELECT 1 AS hit FROM shenlun_attempts WHERE id = ? LIMIT 1`,
      );
      const stmt = db.prepare(
        `INSERT INTO shenlun_ai_feedback (
           attempt_id, question_key, style, raw_text, estimated_score,
           tier, summary, top_actions_json, parsed_json, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(attempt_id) DO UPDATE SET
           question_key = excluded.question_key,
           style = excluded.style,
           raw_text = excluded.raw_text,
           estimated_score = excluded.estimated_score,
           tier = excluded.tier,
           summary = excluded.summary,
           top_actions_json = excluded.top_actions_json,
           parsed_json = excluded.parsed_json,
           updated_at = excluded.updated_at`,
      );
      for (const raw of payload.shenlunAiFeedback) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const attemptId = asBackupString(row.attempt_id);
        const questionKey = asBackupString(row.question_key);
        const rawText = typeof row.raw_text === "string" ? row.raw_text : null;
        if (!attemptId || !questionKey || rawText === null) continue;
        if (!hasAttemptStmt.get(attemptId)) continue;
        const style = row.style === "upgrade" ? "upgrade" : "standard";
        stmt.run(
          attemptId,
          questionKey,
          style,
          rawText,
          asBackupNullableNumber(row.estimated_score),
          asBackupNullableString(row.tier),
          asBackupNullableString(row.summary),
          asBackupNullableString(row.top_actions_json),
          asBackupNullableString(row.parsed_json),
          asBackupInt(row.updated_at, Date.now()),
        );
        imported.shenlunAiFeedback += 1;
      }
    }

    if (
      Array.isArray(payload.shenlunAnnotations) &&
      hasTable(db, "shenlun_annotations")
    ) {
      const stmt = db.prepare(
        `INSERT INTO shenlun_annotations (
           id, question_key, paper_id, material_id, paragraph_id,
           start_offset, end_offset, quote, tag, refined_phrase,
           starred, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           question_key = excluded.question_key,
           paper_id = excluded.paper_id,
           material_id = excluded.material_id,
           paragraph_id = excluded.paragraph_id,
           start_offset = excluded.start_offset,
           end_offset = excluded.end_offset,
           quote = excluded.quote,
           tag = excluded.tag,
           refined_phrase = excluded.refined_phrase,
           starred = excluded.starred,
           updated_at = excluded.updated_at`,
      );
      for (const raw of payload.shenlunAnnotations) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const id = asBackupString(row.id);
        const questionKey = asBackupString(row.question_key);
        const paperId = asBackupString(row.paper_id);
        const materialId = asBackupString(row.material_id);
        const paragraphId = asBackupString(row.paragraph_id);
        const quote = typeof row.quote === "string" ? row.quote : null;
        const rawTag = asBackupString(row.tag) ?? "quote";
        const tag = VALID_SHENLUN_ANNOTATION_TAGS.has(rawTag)
          ? rawTag
          : "quote";
        if (
          !id ||
          !questionKey ||
          !paperId ||
          !materialId ||
          !paragraphId ||
          quote === null
        ) {
          continue;
        }
        const now = Date.now();
        stmt.run(
          id,
          questionKey,
          paperId,
          materialId,
          paragraphId,
          asBackupInt(row.start_offset, 0),
          asBackupInt(row.end_offset, quote.length),
          quote,
          tag,
          asBackupNullableString(row.refined_phrase),
          asBackupInt(row.starred, 0) ? 1 : 0,
          asBackupInt(row.created_at, now),
          asBackupInt(row.updated_at, now),
        );
        imported.shenlunAnnotations += 1;
      }
    }

    if (
      Array.isArray(payload.shenlunPaperSessions) &&
      hasTable(db, "shenlun_paper_sessions")
    ) {
      const stmt = db.prepare(
        `INSERT INTO shenlun_paper_sessions (
           id, paper_id, province, exam_mode, duration_limit_sec,
           started_at, completed_at, abandoned_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           paper_id = excluded.paper_id,
           province = excluded.province,
           exam_mode = excluded.exam_mode,
           duration_limit_sec = excluded.duration_limit_sec,
           completed_at = COALESCE(excluded.completed_at, shenlun_paper_sessions.completed_at),
           abandoned_at = COALESCE(excluded.abandoned_at, shenlun_paper_sessions.abandoned_at)`,
      );
      for (const raw of payload.shenlunPaperSessions) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const id = asBackupString(row.id);
        const paperId = asBackupString(row.paper_id);
        const province = asBackupString(row.province);
        if (!id || !paperId || !province) continue;
        stmt.run(
          id,
          paperId,
          province,
          asBackupInt(row.exam_mode, 1) ? 1 : 0,
          asBackupInt(row.duration_limit_sec, 9000),
          asBackupInt(row.started_at, Date.now()),
          asBackupNullableNumber(row.completed_at),
          asBackupNullableNumber(row.abandoned_at),
        );
        imported.shenlunPaperSessions += 1;
      }
    }

    if (Array.isArray(payload.shenlunPrefs) && hasTable(db, "shenlun_prefs")) {
      const stmt = db.prepare(
        `INSERT INTO shenlun_prefs (key, value_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           value_json = excluded.value_json,
           updated_at = excluded.updated_at`,
      );
      for (const raw of payload.shenlunPrefs) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const key = asBackupString(row.key);
        const valueJson =
          typeof row.value_json === "string" ? row.value_json : null;
        if (!key || valueJson === null) continue;
        stmt.run(key, valueJson, asBackupInt(row.updated_at, Date.now()));
        imported.shenlunPrefs += 1;
      }
    }

    if (
      Array.isArray(payload.shenlunEssayWork) &&
      hasTable(db, "shenlun_essay_work")
    ) {
      const stmt = db.prepare(
        `INSERT INTO shenlun_essay_work (
           question_key, drill_json, template_id, genre, slots_json, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(question_key) DO UPDATE SET
           drill_json = excluded.drill_json,
           template_id = excluded.template_id,
           genre = excluded.genre,
           slots_json = excluded.slots_json,
           updated_at = excluded.updated_at`,
      );
      for (const raw of payload.shenlunEssayWork) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const questionKey = asBackupString(row.question_key);
        if (!questionKey) continue;
        stmt.run(
          questionKey,
          asBackupNullableString(row.drill_json),
          asBackupNullableString(row.template_id),
          asBackupNullableString(row.genre),
          asBackupNullableString(row.slots_json),
          asBackupInt(row.updated_at, Date.now()),
        );
        imported.shenlunEssayWork += 1;
      }
    }

    if (
      Array.isArray(payload.shenlunEssayAssets) &&
      hasTable(db, "shenlun_essay_assets")
    ) {
      const stmt = db.prepare(
        `INSERT INTO shenlun_essay_assets (
           id, kind, title, theme, payload_json, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           kind = excluded.kind,
           title = excluded.title,
           theme = excluded.theme,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`,
      );
      for (const raw of payload.shenlunEssayAssets) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const id = asBackupString(row.id);
        const title = asBackupString(row.title);
        const payloadJson =
          typeof row.payload_json === "string" ? row.payload_json : null;
        if (!id || !title || payloadJson === null) continue;
        const kind =
          row.kind === "custom_material" ? "custom_material" : "saved_template";
        const now = Date.now();
        stmt.run(
          id,
          kind,
          title,
          asBackupNullableString(row.theme),
          payloadJson,
          asBackupInt(row.created_at, now),
          asBackupInt(row.updated_at, now),
        );
        imported.shenlunEssayAssets += 1;
      }
    }

    if (
      Array.isArray(payload.shenlunSmallWork) &&
      hasTable(db, "shenlun_small_work")
    ) {
      const stmt = db.prepare(
        `INSERT INTO shenlun_small_work (
           question_key, audit_json, find_json, buckets_json, updated_at
         ) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(question_key) DO UPDATE SET
           audit_json = excluded.audit_json,
           find_json = excluded.find_json,
           buckets_json = excluded.buckets_json,
           updated_at = excluded.updated_at`,
      );
      for (const raw of payload.shenlunSmallWork) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const questionKey = asBackupString(row.question_key);
        if (!questionKey) continue;
        stmt.run(
          questionKey,
          asBackupNullableString(row.audit_json),
          asBackupNullableString(row.find_json),
          asBackupNullableString(row.buckets_json),
          asBackupInt(row.updated_at, Date.now()),
        );
        imported.shenlunSmallWork += 1;
      }
    }

    if (
      Array.isArray(payload.shenlunMicroDrills) &&
      hasTable(db, "shenlun_micro_drills")
    ) {
      const stmt = db.prepare(
        `INSERT INTO shenlun_micro_drills (
           id, skill_kind, total_count, correct_count, payload_json, created_at
         ) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           skill_kind = excluded.skill_kind,
           total_count = excluded.total_count,
           correct_count = excluded.correct_count,
           payload_json = excluded.payload_json`,
      );
      for (const raw of payload.shenlunMicroDrills) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const id = asBackupString(row.id);
        const skillKind = asBackupString(row.skill_kind);
        if (
          !id ||
          !skillKind ||
          !VALID_SHENLUN_MICRO_DRILL_SKILLS.has(skillKind)
        ) {
          continue;
        }
        stmt.run(
          id,
          skillKind,
          asBackupInt(row.total_count, 1),
          asBackupInt(row.correct_count, 0),
          asBackupNullableString(row.payload_json),
          asBackupInt(row.created_at, Date.now()),
        );
        imported.shenlunMicroDrills += 1;
      }
    }

    if (
      Array.isArray(payload.interactiveBlockStates) &&
      hasTable(db, "interactive_block_states")
    ) {
      const stmt = db.prepare(
        `INSERT INTO interactive_block_states (
           course_key, block_id, lesson_id, choice, correct, payload_json, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(course_key, block_id) DO UPDATE SET
           lesson_id = COALESCE(excluded.lesson_id, interactive_block_states.lesson_id),
           choice = excluded.choice,
           correct = excluded.correct,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`,
      );
      for (const raw of payload.interactiveBlockStates) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const courseKey = asBackupString(row.course_key);
        const blockId = asBackupString(row.block_id);
        const choice = typeof row.choice === "string" ? row.choice : null;
        if (!courseKey || !blockId || choice === null) continue;
        stmt.run(
          courseKey,
          blockId,
          asBackupNullableString(row.lesson_id),
          choice,
          asBackupInt(row.correct, 0) ? 1 : 0,
          asBackupNullableString(row.payload_json),
          asBackupInt(row.updated_at, Date.now()),
        );
        imported.interactiveBlockStates += 1;
      }
    }

    if (
      Array.isArray(payload.qbankSessions) &&
      hasTable(db, "qbank_sessions")
    ) {
      const validModes = new Set(["mock", "material", "topic", "pitfall", "review"]);
      const validStatuses = new Set(["in_progress", "completed", "abandoned"]);
      const stmt = db.prepare(
        `INSERT INTO qbank_sessions (
           id, bank_key, set_no, mode, status, material_no,
           time_limit_sec, elapsed_sec, current_index,
           answers_json, excluded_json, material_durations_json, question_durations_json,
           total_questions, answered_count, correct_count,
           started_at, updated_at, completed_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           status = excluded.status,
           time_limit_sec = excluded.time_limit_sec,
           elapsed_sec = excluded.elapsed_sec,
           current_index = excluded.current_index,
           answers_json = excluded.answers_json,
           excluded_json = excluded.excluded_json,
           material_durations_json = excluded.material_durations_json,
           question_durations_json = excluded.question_durations_json,
           total_questions = excluded.total_questions,
           answered_count = excluded.answered_count,
           correct_count = excluded.correct_count,
           updated_at = excluded.updated_at,
           completed_at = excluded.completed_at`,
      );
      for (const raw of payload.qbankSessions) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const id = asBackupString(row.id);
        const bankKey = asBackupString(row.bank_key);
        const mode = asBackupString(row.mode);
        const status = asBackupString(row.status);
        if (
          !id ||
          !bankKey ||
          !mode ||
          !validModes.has(mode) ||
          !status ||
          !validStatuses.has(status)
        ) {
          continue;
        }
        const now = Date.now();
        stmt.run(
          id,
          bankKey,
          asBackupInt(row.set_no, 1),
          mode,
          status,
          asBackupNullableNumber(row.material_no) !== null
            ? asBackupInt(row.material_no, 1)
            : null,
          asBackupNullableNumber(row.time_limit_sec) !== null
            ? asBackupInt(row.time_limit_sec, 1500)
            : null,
          asBackupInt(row.elapsed_sec, 0),
          asBackupInt(row.current_index, 0),
          typeof row.answers_json === "string" ? row.answers_json : "{}",
          typeof row.excluded_json === "string" ? row.excluded_json : "{}",
          typeof row.material_durations_json === "string"
            ? row.material_durations_json
            : "{}",
          typeof row.question_durations_json === "string"
            ? row.question_durations_json
            : "{}",
          asBackupInt(row.total_questions, 20),
          asBackupInt(row.answered_count, 0),
          asBackupInt(row.correct_count, 0),
          asBackupInt(row.started_at, now),
          asBackupInt(row.updated_at, now),
          asBackupNullableNumber(row.completed_at) !== null
            ? asBackupInt(row.completed_at, now)
            : null,
        );
        imported.qbankSessions += 1;
      }
    }

    if (
      Array.isArray(payload.userExamPrefs) &&
      hasTable(db, "user_exam_prefs")
    ) {
      const stmt = db.prepare(
        `INSERT INTO user_exam_prefs (
           id, preset_key, exam_date, target_score, updated_at
         ) VALUES (1, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           preset_key = excluded.preset_key,
           exam_date = excluded.exam_date,
           target_score = excluded.target_score,
           updated_at = excluded.updated_at`,
      );
      for (const raw of payload.userExamPrefs) {
        const row = asBackupRecord(raw);
        if (!row) continue;
        const rawPreset = asBackupNullableString(row.preset_key);
        const presetKey =
          rawPreset && getExamPreset(rawPreset.trim())
            ? getExamPreset(rawPreset.trim())!.id
            : null;
        const rawExamDate = asBackupNullableString(row.exam_date);
        const trimmedExamDate = rawExamDate ? rawExamDate.trim() : null;
        const examDate =
          trimmedExamDate && isValidExamDate(trimmedExamDate)
            ? trimmedExamDate
            : null;
        const rawTargetScore = asBackupNullableNumber(row.target_score);
        const targetScore =
          rawTargetScore !== null && rawTargetScore >= 0 && rawTargetScore <= 200
            ? Math.round(rawTargetScore * 100) / 100
            : null;
        stmt.run(
          presetKey,
          examDate,
          targetScore,
          asBackupInt(row.updated_at, Date.now()),
        );
        imported.userExamPrefs += 1;
      }
    }
  });

  return { imported };
}
