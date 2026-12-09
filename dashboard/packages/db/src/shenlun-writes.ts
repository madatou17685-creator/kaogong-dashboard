import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "./db.ts";
import {
  ANNOTATION_TAG_SET,
  REVIEW_STATUS_SET,
  makeId,
  type ShenlunAnnotationTag,
  type ShenlunAttemptMode,
  type ShenlunInputMedium,
  type ShenlunReviewItemKind,
  type ShenlunReviewStatus,
} from "./shenlun-common.ts";
import {
  mapAnnotationRow,
  mapAttemptRow,
  mapReviewRow,
  mapSessionRow,
  normalizeErrorCauses,
  type ShenlunAnnotationRecord,
  type ShenlunAttemptRecord,
  type ShenlunPaperSessionRecord,
  type ShenlunReviewRecord,
} from "./shenlun-types.ts";

export function saveShenlunDraft(
  db: DatabaseSync,
  input: {
    questionKey: string;
    paperId: string;
    paperSessionId?: string | null;
    inputMedium?: ShenlunInputMedium;
    answerText: string;
    charCount: number;
    gridCells: number;
    elapsedSec: number;
    scaffoldJson?: string | null;
    questionHash?: string | null;
    rubricVersion?: string | null;
    now?: number;
  },
): ShenlunAttemptRecord {
  const now = input.now ?? Date.now();
  const medium: ShenlunInputMedium =
    input.inputMedium === "paper" ? "paper" : "keyboard";
  return withTransaction(db, () => {
    const existing = db
      .prepare(
        `SELECT * FROM shenlun_attempts
         WHERE question_key = ? AND mode = 'draft'
         ORDER BY updated_at DESC LIMIT 1`,
      )
      .get(input.questionKey) as Record<string, unknown> | undefined;

    if (existing) {
      const id = String(existing.id);
      db.prepare(
        `UPDATE shenlun_attempts
         SET paper_session_id = ?, input_medium = ?, answer_text = ?,
             char_count = ?, grid_cells = ?, elapsed_sec = ?,
             scaffold_json = ?, question_hash = ?, rubric_version = ?,
             updated_at = ?
         WHERE id = ?`,
      ).run(
        input.paperSessionId ?? null,
        medium,
        input.answerText,
        Math.max(0, Math.round(input.charCount)),
        Math.max(0, Math.round(input.gridCells)),
        Math.max(0, Math.round(input.elapsedSec)),
        input.scaffoldJson ?? null,
        input.questionHash ?? null,
        input.rubricVersion ?? null,
        now,
        id,
      );
      const updated = db
        .prepare(`SELECT * FROM shenlun_attempts WHERE id = ?`)
        .get(id) as Record<string, unknown>;
      return mapAttemptRow(updated);
    }

    const id = makeId("sldraft");
    db.prepare(
      `INSERT INTO shenlun_attempts (
         id, question_key, paper_id, paper_session_id, mode, input_medium,
         answer_text, char_count, grid_cells, elapsed_sec, scaffold_json,
         question_hash, rubric_version, created_at, updated_at, submitted_at
       ) VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    ).run(
      id,
      input.questionKey,
      input.paperId,
      input.paperSessionId ?? null,
      medium,
      input.answerText,
      Math.max(0, Math.round(input.charCount)),
      Math.max(0, Math.round(input.gridCells)),
      Math.max(0, Math.round(input.elapsedSec)),
      input.scaffoldJson ?? null,
      input.questionHash ?? null,
      input.rubricVersion ?? null,
      now,
      now,
    );
    const created = db
      .prepare(`SELECT * FROM shenlun_attempts WHERE id = ?`)
      .get(id) as Record<string, unknown>;
    return mapAttemptRow(created);
  });
}

export function submitShenlunAttempt(
  db: DatabaseSync,
  input: {
    questionKey: string;
    paperId: string;
    paperSessionId?: string | null;
    mode: Exclude<ShenlunAttemptMode, "draft">;
    inputMedium?: ShenlunInputMedium;
    answerText: string;
    charCount: number;
    gridCells: number;
    elapsedSec: number;
    scaffoldJson?: string | null;
    questionHash?: string | null;
    rubricVersion?: string | null;
    now?: number;
  },
): ShenlunAttemptRecord {
  const now = input.now ?? Date.now();
  const medium: ShenlunInputMedium =
    input.inputMedium === "paper" ? "paper" : "keyboard";
  return withTransaction(db, () => {
    const id = makeId("slatt");
    db.prepare(
      `INSERT INTO shenlun_attempts (
         id, question_key, paper_id, paper_session_id, mode, input_medium,
         answer_text, char_count, grid_cells, elapsed_sec, scaffold_json,
         question_hash, rubric_version, created_at, updated_at, submitted_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      input.questionKey,
      input.paperId,
      input.paperSessionId ?? null,
      input.mode,
      medium,
      input.answerText,
      Math.max(0, Math.round(input.charCount)),
      Math.max(0, Math.round(input.gridCells)),
      Math.max(0, Math.round(input.elapsedSec)),
      input.scaffoldJson ?? null,
      input.questionHash ?? null,
      input.rubricVersion ?? null,
      now,
      now,
      now,
    );

    // 清除当前题草稿，避免提交后还残留旧草稿
    db.prepare(
      `DELETE FROM shenlun_attempts WHERE question_key = ? AND mode = 'draft'`,
    ).run(input.questionKey);

    const row = db
      .prepare(`SELECT * FROM shenlun_attempts WHERE id = ?`)
      .get(id) as Record<string, unknown>;
    return mapAttemptRow(row);
  });
}

export function upsertShenlunReview(
  db: DatabaseSync,
  input: {
    attemptId: string;
    questionKey: string;
    itemKind: ShenlunReviewItemKind;
    itemId: string;
    status: ShenlunReviewStatus;
    errorCauses?: readonly string[];
    matchedQuote?: string | null;
    note?: string | null;
    now?: number;
  },
): ShenlunReviewRecord {
  const now = input.now ?? Date.now();
  const causes = normalizeErrorCauses(input.errorCauses);
  if (!REVIEW_STATUS_SET.has(input.status)) {
    throw new Error(`无效的自评状态：${String(input.status)}`);
  }
  const status: ShenlunReviewStatus = input.status;
  return withTransaction(db, () => {
    db.prepare(
      `INSERT INTO shenlun_reviews (
         attempt_id, question_key, item_kind, item_id, status,
         error_causes_json, matched_quote, note, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(attempt_id, item_kind, item_id) DO UPDATE SET
         status = excluded.status,
         error_causes_json = excluded.error_causes_json,
         matched_quote = excluded.matched_quote,
         note = excluded.note,
         updated_at = excluded.updated_at`,
    ).run(
      input.attemptId,
      input.questionKey,
      input.itemKind,
      input.itemId,
      status,
      causes.length > 0 ? JSON.stringify(causes) : null,
      input.matchedQuote ?? null,
      input.note ?? null,
      now,
    );

    const row = db
      .prepare(
        `SELECT * FROM shenlun_reviews
         WHERE attempt_id = ? AND item_kind = ? AND item_id = ?`,
      )
      .get(input.attemptId, input.itemKind, input.itemId) as Record<
      string,
      unknown
    >;
    return mapReviewRow(row);
  });
}

export function upsertShenlunAnnotation(
  db: DatabaseSync,
  input: {
    id?: string;
    questionKey: string;
    paperId: string;
    materialId: string;
    paragraphId: string;
    startOffset: number;
    endOffset: number;
    quote: string;
    tag: ShenlunAnnotationTag;
    refinedPhrase?: string | null;
    starred?: boolean;
    now?: number;
  },
): ShenlunAnnotationRecord {
  const now = input.now ?? Date.now();
  const id =
    input.id && input.id.trim().length > 0 ? input.id.trim() : makeId("slann");
  if (!ANNOTATION_TAG_SET.has(input.tag)) {
    throw new Error(`不支持的批注标签：${String(input.tag)}`);
  }
  const tag: ShenlunAnnotationTag = input.tag;
  return withTransaction(db, () => {
    db.prepare(
      `INSERT INTO shenlun_annotations (
         id, question_key, paper_id, material_id, paragraph_id,
         start_offset, end_offset, quote, tag, refined_phrase,
         starred, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         tag = excluded.tag,
         refined_phrase = excluded.refined_phrase,
         starred = excluded.starred,
         updated_at = excluded.updated_at`,
    ).run(
      id,
      input.questionKey,
      input.paperId,
      input.materialId,
      input.paragraphId,
      Math.max(0, Math.round(input.startOffset)),
      Math.max(0, Math.round(input.endOffset)),
      input.quote,
      tag,
      input.refinedPhrase ?? null,
      input.starred ? 1 : 0,
      now,
      now,
    );
    const row = db
      .prepare(`SELECT * FROM shenlun_annotations WHERE id = ?`)
      .get(id) as Record<string, unknown>;
    return mapAnnotationRow(row);
  });
}

export function deleteShenlunAnnotation(db: DatabaseSync, id: string): boolean {
  return withTransaction(db, () => {
    const res = db
      .prepare(`DELETE FROM shenlun_annotations WHERE id = ?`)
      .run(id);
    return Number(res.changes ?? 0) > 0;
  });
}

export function startShenlunPaperSession(
  db: DatabaseSync,
  input: {
    paperId: string;
    province: string;
    examMode?: boolean;
    durationLimitSec?: number;
    now?: number;
  },
): ShenlunPaperSessionRecord {
  const now = input.now ?? Date.now();
  return withTransaction(db, () => {
    // 若同卷已有未结束会话，先标为放弃再开新会话
    db.prepare(
      `UPDATE shenlun_paper_sessions
       SET abandoned_at = ?
       WHERE paper_id = ? AND completed_at IS NULL AND abandoned_at IS NULL`,
    ).run(now, input.paperId);

    const id = makeId("slses");
    db.prepare(
      `INSERT INTO shenlun_paper_sessions (
         id, paper_id, province, exam_mode, duration_limit_sec,
         started_at, completed_at, abandoned_at
       ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)`,
    ).run(
      id,
      input.paperId,
      input.province,
      input.examMode === false ? 0 : 1,
      Math.max(600, Math.round(input.durationLimitSec ?? 9000)),
      now,
    );
    const row = db
      .prepare(`SELECT * FROM shenlun_paper_sessions WHERE id = ?`)
      .get(id) as Record<string, unknown>;
    return mapSessionRow(row);
  });
}

export function finishShenlunPaperSession(
  db: DatabaseSync,
  sessionId: string,
  outcome: "complete" | "abandon",
  now: number = Date.now(),
): ShenlunPaperSessionRecord | null {
  return withTransaction(db, () => {
    const col = outcome === "complete" ? "completed_at" : "abandoned_at";
    db.prepare(
      `UPDATE shenlun_paper_sessions SET ${col} = ? WHERE id = ? AND completed_at IS NULL AND abandoned_at IS NULL`,
    ).run(now, sessionId);
    const row = db
      .prepare(`SELECT * FROM shenlun_paper_sessions WHERE id = ?`)
      .get(sessionId) as Record<string, unknown> | undefined;
    return row ? mapSessionRow(row) : null;
  });
}

export function setShenlunPref(
  db: DatabaseSync,
  key: string,
  value: unknown,
  now: number = Date.now(),
): void {
  withTransaction(db, () => {
    db.prepare(
      `INSERT INTO shenlun_prefs (key, value_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    ).run(key, JSON.stringify(value), now);
  });
}
