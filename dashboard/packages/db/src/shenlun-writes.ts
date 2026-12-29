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
  mapAiFeedbackRow,
  mapAnnotationRow,
  mapAttemptRow,
  mapReviewRow,
  mapSessionRow,
  normalizeErrorCauses,
  type ShenlunAiFeedbackRecord,
  type ShenlunAiFeedbackStyle,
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
  const sessionId = input.paperSessionId ?? null;
  return withTransaction(db, () => {
    const existing = (
      sessionId
        ? db
            .prepare(
              `SELECT * FROM shenlun_attempts
               WHERE question_key = ? AND mode = 'draft' AND paper_session_id = ?
               ORDER BY updated_at DESC LIMIT 1`,
            )
            .get(input.questionKey, sessionId)
        : db
            .prepare(
              `SELECT * FROM shenlun_attempts
               WHERE question_key = ? AND mode = 'draft' AND paper_session_id IS NULL
               ORDER BY updated_at DESC LIMIT 1`,
            )
            .get(input.questionKey)
    ) as Record<string, unknown> | undefined;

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
    let targetId: string | null = null;

    // 整卷模考尚未交卷期间修改同题二次保存：原位更新该场次已有答卷，保证每题仅保留 1 份最新有效答卷且保留外键 id
    if (input.paperSessionId) {
      const existingActive = db
        .prepare(
          `SELECT a.id FROM shenlun_attempts a
           JOIN shenlun_paper_sessions s ON s.id = a.paper_session_id
           WHERE a.question_key = ? AND a.paper_session_id = ? AND a.mode != 'draft'
             AND s.completed_at IS NULL AND s.abandoned_at IS NULL
           ORDER BY a.updated_at DESC LIMIT 1`,
        )
        .get(input.questionKey, input.paperSessionId) as
        | { id?: string }
        | undefined;
      if (existingActive?.id) {
        targetId = existingActive.id;
        db.prepare(
          `UPDATE shenlun_attempts
           SET mode = ?, input_medium = ?, answer_text = ?,
               char_count = ?, grid_cells = ?, elapsed_sec = ?,
               scaffold_json = ?, question_hash = ?, rubric_version = ?,
               updated_at = ?, submitted_at = ?
           WHERE id = ?`,
        ).run(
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
          targetId,
        );
      }
    }

    if (!targetId) {
      targetId = makeId("slatt");
      db.prepare(
        `INSERT INTO shenlun_attempts (
           id, question_key, paper_id, paper_session_id, mode, input_medium,
           answer_text, char_count, grid_cells, elapsed_sec, scaffold_json,
           question_hash, rubric_version, created_at, updated_at, submitted_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        targetId,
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
    }

    // 清除当前作用域草稿，避免提交后还残留旧草稿，同时保留自由/模考另一侧草稿
    if (input.paperSessionId) {
      db.prepare(
        `DELETE FROM shenlun_attempts WHERE question_key = ? AND mode = 'draft' AND paper_session_id = ?`,
      ).run(input.questionKey, input.paperSessionId);
    } else {
      db.prepare(
        `DELETE FROM shenlun_attempts WHERE question_key = ? AND mode = 'draft' AND paper_session_id IS NULL`,
      ).run(input.questionKey);
    }

    const row = db
      .prepare(`SELECT * FROM shenlun_attempts WHERE id = ?`)
      .get(targetId) as Record<string, unknown>;
    return mapAttemptRow(row);
  });
}

export function deleteShenlunAttempt(
  db: DatabaseSync,
  attemptId: string,
): boolean {
  return withTransaction(db, () => {
    const existing = db
      .prepare(`SELECT id, mode FROM shenlun_attempts WHERE id = ?`)
      .get(attemptId) as { id?: string; mode?: string } | undefined;
    if (!existing || existing.mode === "draft") {
      return false;
    }
    db.prepare(`DELETE FROM shenlun_reviews WHERE attempt_id = ?`).run(
      attemptId,
    );
    const hasAiTable = db
      .prepare(
        `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'shenlun_ai_feedback'`,
      )
      .get();
    if (hasAiTable) {
      db.prepare(`DELETE FROM shenlun_ai_feedback WHERE attempt_id = ?`).run(
        attemptId,
      );
    }
    const res = db
      .prepare(
        `DELETE FROM shenlun_attempts WHERE id = ? AND mode != 'draft'`,
      )
      .run(attemptId);
    return Number(res.changes ?? 0) > 0;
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
      Math.min(18000, Math.max(600, Math.round(input.durationLimitSec ?? 9000))),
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
    const updateRes = db
      .prepare(
        `UPDATE shenlun_paper_sessions SET ${col} = ? WHERE id = ? AND completed_at IS NULL AND abandoned_at IS NULL`,
      )
      .run(now, sessionId);

    if (outcome === "complete" && Number(updateRes.changes ?? 0) > 0) {
      // 整卷交卷时，自动将该场模考中尚未手动提交的非空草稿转为正式交卷记录，防止切题后漏交
      const draftRows = db
        .prepare(
          `SELECT * FROM shenlun_attempts
           WHERE paper_session_id = ? AND mode = 'draft'
           ORDER BY updated_at ASC`,
        )
        .all(sessionId) as Record<string, unknown>[];

      const findSessionSubmittedStmt = db.prepare(
        `SELECT id, answer_text, char_count FROM shenlun_attempts
         WHERE paper_session_id = ? AND question_key = ? AND mode != 'draft'
         ORDER BY updated_at DESC LIMIT 1`,
      );
      const updateExistingStmt = db.prepare(
        `UPDATE shenlun_attempts
         SET input_medium = ?, answer_text = ?, char_count = ?,
             grid_cells = ?, elapsed_sec = ?, scaffold_json = ?,
             question_hash = ?, rubric_version = ?, updated_at = ?, submitted_at = ?
         WHERE id = ?`,
      );
      const insertStmt = db.prepare(
        `INSERT INTO shenlun_attempts (
           id, question_key, paper_id, paper_session_id, mode, input_medium,
           answer_text, char_count, grid_cells, elapsed_sec, scaffold_json,
           question_hash, rubric_version, created_at, updated_at, submitted_at
         ) VALUES (?, ?, ?, ?, 'initial', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      const deleteDraftStmt = db.prepare(
        `DELETE FROM shenlun_attempts WHERE id = ?`,
      );

      for (const draftRow of draftRows) {
        const answerText = String(draftRow.answer_text ?? "");
        const inputMedium: ShenlunInputMedium =
          draftRow.input_medium === "paper" ? "paper" : "keyboard";
        const charCount = Number(draftRow.char_count ?? 0);
        const hasContent =
          answerText.trim().length > 0 ||
          (inputMedium === "paper" && charCount > 0);

        if (hasContent) {
          const existing = findSessionSubmittedStmt.get(
            sessionId,
            String(draftRow.question_key),
          ) as { id?: string; answer_text?: string; char_count?: number } | undefined;
          if (existing?.id) {
            if (
              existing.answer_text !== answerText ||
              Number(existing.char_count ?? 0) !== charCount
            ) {
              updateExistingStmt.run(
                inputMedium,
                answerText,
                Math.max(0, Math.round(charCount)),
                Math.max(0, Math.round(Number(draftRow.grid_cells ?? 0))),
                Math.max(0, Math.round(Number(draftRow.elapsed_sec ?? 0))),
                draftRow.scaffold_json != null ? String(draftRow.scaffold_json) : null,
                draftRow.question_hash != null ? String(draftRow.question_hash) : null,
                draftRow.rubric_version != null ? String(draftRow.rubric_version) : null,
                now,
                now,
                existing.id,
              );
            }
          } else {
            insertStmt.run(
              makeId("slatt"),
              String(draftRow.question_key),
              String(draftRow.paper_id),
              sessionId,
              inputMedium,
              answerText,
              Math.max(0, Math.round(charCount)),
              Math.max(0, Math.round(Number(draftRow.grid_cells ?? 0))),
              Math.max(0, Math.round(Number(draftRow.elapsed_sec ?? 0))),
              draftRow.scaffold_json != null ? String(draftRow.scaffold_json) : null,
              draftRow.question_hash != null ? String(draftRow.question_hash) : null,
              draftRow.rubric_version != null ? String(draftRow.rubric_version) : null,
              Number(draftRow.created_at ?? now),
              now,
              now,
            );
          }
        }
        deleteDraftStmt.run(String(draftRow.id));
      }
    }

    const row = db
      .prepare(`SELECT * FROM shenlun_paper_sessions WHERE id = ?`)
      .get(sessionId) as Record<string, unknown> | undefined;
    return row ? mapSessionRow(row) : null;
  });
}

export function batchUpsertShenlunReviews(
  db: DatabaseSync,
  items: ReadonlyArray<{
    attemptId: string;
    questionKey: string;
    itemKind: ShenlunReviewItemKind;
    itemId: string;
    status: ShenlunReviewStatus;
    errorCauses?: readonly string[];
    matchedQuote?: string | null;
    note?: string | null;
  }>,
  now: number = Date.now(),
): ShenlunReviewRecord[] {
  if (items.length === 0) return [];
  for (const item of items) {
    if (!REVIEW_STATUS_SET.has(item.status)) {
      throw new Error(`无效的自评状态：${String(item.status)}`);
    }
  }
  return withTransaction(db, () => {
    const stmt = db.prepare(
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
    );
    const selectStmt = db.prepare(
      `SELECT * FROM shenlun_reviews
       WHERE attempt_id = ? AND item_kind = ? AND item_id = ?`,
    );
    const results: ShenlunReviewRecord[] = [];
    for (const item of items) {
      const causes = normalizeErrorCauses(item.errorCauses);
      stmt.run(
        item.attemptId,
        item.questionKey,
        item.itemKind,
        item.itemId,
        item.status,
        causes.length > 0 ? JSON.stringify(causes) : null,
        item.matchedQuote ?? null,
        item.note ?? null,
        now,
      );
      const row = selectStmt.get(
        item.attemptId,
        item.itemKind,
        item.itemId,
      ) as Record<string, unknown>;
      results.push(mapReviewRow(row));
    }
    return results;
  });
}

export function upsertShenlunAiFeedback(
  db: DatabaseSync,
  input: {
    attemptId: string;
    questionKey: string;
    style?: ShenlunAiFeedbackStyle;
    rawText: string;
    estimatedScore?: number | null;
    tier?: string | null;
    summary?: string | null;
    topActions?: readonly string[];
    parsedJson?: string | null;
    now?: number;
  },
): ShenlunAiFeedbackRecord {
  const now = input.now ?? Date.now();
  const style: ShenlunAiFeedbackStyle =
    input.style === "upgrade" ? "upgrade" : "standard";
  const topActions = (input.topActions ?? [])
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const score =
    typeof input.estimatedScore === "number" &&
    Number.isFinite(input.estimatedScore)
      ? input.estimatedScore
      : null;
  return withTransaction(db, () => {
    db.prepare(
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
    ).run(
      input.attemptId,
      input.questionKey,
      style,
      input.rawText,
      score,
      input.tier ?? null,
      input.summary ?? null,
      topActions.length > 0 ? JSON.stringify(topActions) : null,
      input.parsedJson ?? null,
      now,
    );
    const row = db
      .prepare(`SELECT * FROM shenlun_ai_feedback WHERE attempt_id = ?`)
      .get(input.attemptId) as Record<string, unknown>;
    return mapAiFeedbackRow(row);
  });
}

export function deleteShenlunAiFeedback(
  db: DatabaseSync,
  attemptId: string,
): boolean {
  return withTransaction(db, () => {
    const res = db
      .prepare(`DELETE FROM shenlun_ai_feedback WHERE attempt_id = ?`)
      .run(attemptId);
    return Number(res.changes ?? 0) > 0;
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

function readPrefMapInTx(
  db: DatabaseSync,
  prefKey: string,
): Record<string, unknown> {
  const row = db
    .prepare(`SELECT value_json FROM shenlun_prefs WHERE key = ?`)
    .get(prefKey) as { value_json: string } | undefined;
  if (!row) return {};
  try {
    const parsed: unknown = JSON.parse(row.value_json);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
    ) {
      return { ...(parsed as Record<string, unknown>) };
    }
  } catch {
    // 损坏 JSON 安全回退为空对象
  }
  return {};
}

function readPrefStringArrayInTx(
  db: DatabaseSync,
  prefKey: string,
): string[] {
  const row = db
    .prepare(`SELECT value_json FROM shenlun_prefs WHERE key = ?`)
    .get(prefKey) as { value_json: string } | undefined;
  if (!row) return [];
  try {
    const parsed: unknown = JSON.parse(row.value_json);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === "string");
    }
  } catch {
    // 损坏 JSON 安全回退为空数组
  }
  return [];
}

function writePrefInTx(
  db: DatabaseSync,
  prefKey: string,
  value: unknown,
  now: number,
): void {
  db.prepare(
    `INSERT INTO shenlun_prefs (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
  ).run(prefKey, JSON.stringify(value), now);
}

function mergeShenlunPrefMapEntry<T>(
  db: DatabaseSync,
  prefKey: string,
  entryKey: string,
  entryValue: T,
  now: number = Date.now(),
): Record<string, unknown> {
  return withTransaction(db, () => {
    const map = readPrefMapInTx(db, prefKey);
    map[entryKey] = entryValue;
    writePrefInTx(db, prefKey, map, now);
    return map;
  });
}

/**
 * 原子更新单条素材 SRS 记忆卡，并在传入 mastered 时于同一事务内同步更新 arsenal_mastered。
 */
export function upsertShenlunArsenalSrsCard(
  db: DatabaseSync,
  input: {
    cardId: string;
    entry: Record<string, unknown>;
    mastered?: boolean;
    now?: number;
  },
): { cardId: string; entry: Record<string, unknown>; mastered?: boolean } {
  const now = input.now ?? Date.now();
  return withTransaction(db, () => {
    const map = readPrefMapInTx(db, "arsenal_srs");
    map[input.cardId] = input.entry;
    writePrefInTx(db, "arsenal_srs", map, now);

    if (typeof input.mastered === "boolean") {
      const list = readPrefStringArrayInTx(db, "arsenal_mastered");
      const has = list.includes(input.cardId);
      if (input.mastered && !has) {
        list.push(input.cardId);
        writePrefInTx(db, "arsenal_mastered", list, now);
      } else if (!input.mastered && has) {
        writePrefInTx(
          db,
          "arsenal_mastered",
          list.filter((id) => id !== input.cardId),
          now,
        );
      }
    }
    return {
      cardId: input.cardId,
      entry: input.entry,
      ...(typeof input.mastered === "boolean"
        ? { mastered: input.mastered }
        : {}),
    };
  });
}

/**
 * 原子更新单道大作文立意提纲草稿，避免整包覆盖并发写入丢失其它题目。
 */
export function upsertShenlunEssayOutline(
  db: DatabaseSync,
  input: {
    drillId: string;
    outline: Record<string, unknown>;
    now?: number;
  },
): { drillId: string; outline: Record<string, unknown> } {
  const now = input.now ?? Date.now();
  mergeShenlunPrefMapEntry(
    db,
    "drills_essay_outlines",
    input.drillId,
    input.outline,
    now,
  );
  return { drillId: input.drillId, outline: input.outline };
}

/**
 * 原子更新单个整卷模考会话的暂停统计记录。
 */
export function upsertShenlunExamPause(
  db: DatabaseSync,
  input: {
    sessionId: string;
    pauseState: {
      pauseCount: number;
      pausedTotalSec: number;
      pausedAt: number | null;
    };
    now?: number;
  },
): {
  sessionId: string;
  pauseState: {
    pauseCount: number;
    pausedTotalSec: number;
    pausedAt: number | null;
  };
} {
  const now = input.now ?? Date.now();
  mergeShenlunPrefMapEntry(
    db,
    "exam_session_pauses",
    input.sessionId,
    input.pauseState,
    now,
  );
  return { sessionId: input.sessionId, pauseState: input.pauseState };
}
