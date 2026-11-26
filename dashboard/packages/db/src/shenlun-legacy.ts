import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "./db.ts";
import {
  REVIEW_STATUS_SET,
  makeId,
  type ShenlunAnnotationTag,
  type ShenlunAttemptMode,
  type ShenlunUnifiedErrorCause,
} from "./shenlun-common.ts";

function isObj(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function mapLegacyCause(cause: unknown): ShenlunUnifiedErrorCause | null {
  if (typeof cause !== "string") return null;
  switch (cause) {
    case "material-reading":
    case "missing-point":
      return "material-miss";
    case "method":
      return "audit-drift";
    case "structure":
      return "grouping-weak";
    case "expression":
      return "word-overflow";
    case "time":
      return "word-overflow";
    default:
      return null;
  }
}

function mapLegacyTag(kind: unknown): ShenlunAnnotationTag {
  if (typeof kind !== "string") return "quote";
  if (kind === "problem" || kind === "issue") return "problem";
  if (kind === "cause" || kind === "reason") return "cause";
  if (kind === "measure" || kind === "action") return "measure";
  if (kind === "effect" || kind === "result") return "effect";
  return "quote";
}

export interface LegacyShenlunMigrationResult {
  migratedKeys: string[];
  importedAttempts: number;
  importedReviews: number;
  importedAnnotations: number;
  importedSessions: number;
  importedMethodLessons: number;
}

export function migrateLegacyShenlunLocalStorage(
  db: DatabaseSync,
  stores: Record<string, string>,
  now: number = Date.now(),
): LegacyShenlunMigrationResult {
  const result: LegacyShenlunMigrationResult = {
    migratedKeys: [],
    importedAttempts: 0,
    importedReviews: 0,
    importedAnnotations: 0,
    importedSessions: 0,
    importedMethodLessons: 0,
  };

  return withTransaction(db, () => {
    const existingKeys = new Set(
      (
        db
          .prepare(`SELECT storage_key FROM migration_log`)
          .all() as Array<{ storage_key: string }>
      ).map((r) => r.storage_key),
    );

    const markMigrated = (key: string, count: number): void => {
      db.prepare(
        `INSERT OR IGNORE INTO migration_log (storage_key, migrated_at, item_count) VALUES (?, ?, ?)`,
      ).run(key, now, count);
      result.migratedKeys.push(key);
    };

    // 1. kg:shenlun:v1 (草稿 + 历史 attempts + 逐点/大作文自评)
    const mainKey = "kg:shenlun:v1";
    if (stores[mainKey] && !existingKeys.has(mainKey)) {
      let count = 0;
      try {
        const parsed: unknown = JSON.parse(stores[mainKey]);
        if (isObj(parsed) && isObj(parsed.questions)) {
          for (const [questionKey, qVal] of Object.entries(parsed.questions)) {
            if (!isObj(qVal)) continue;
            const paperId = questionKey.split("/")[0] ?? "unknown";

            if (isObj(qVal.draft) && typeof qVal.draft.text === "string" && qVal.draft.text.trim().length > 0) {
              const updatedAt = Number(qVal.draft.updatedAt ?? now);
              db.prepare(
                `INSERT OR IGNORE INTO shenlun_attempts (
                   id, question_key, paper_id, paper_session_id, mode, input_medium,
                   answer_text, char_count, grid_cells, elapsed_sec, scaffold_json,
                   question_hash, rubric_version, created_at, updated_at, submitted_at
                 ) VALUES (?, ?, ?, NULL, 'draft', 'keyboard', ?, ?, ?, ?, NULL, ?, ?, ?, ?, NULL)`,
              ).run(
                `legacy_draft_${questionKey}`,
                questionKey,
                paperId,
                qVal.draft.text,
                qVal.draft.text.replace(/\s+/g, "").length,
                Number(qVal.draft.occupiedCells ?? 0),
                Number(qVal.draft.elapsedSeconds ?? 0),
                typeof qVal.draft.questionHash === "string" ? qVal.draft.questionHash : null,
                typeof qVal.draft.rubricVersion === "string" ? qVal.draft.rubricVersion : null,
                updatedAt,
                updatedAt,
              );
              result.importedAttempts += 1;
              count += 1;
            }

            if (Array.isArray(qVal.attempts)) {
              for (const rawAttempt of qVal.attempts) {
                if (!isObj(rawAttempt) || typeof rawAttempt.id !== "string") continue;
                const mode: ShenlunAttemptMode =
                  rawAttempt.mode === "revision" || rawAttempt.mode === "retest"
                    ? rawAttempt.mode
                    : "initial";
                const text = typeof rawAttempt.text === "string" ? rawAttempt.text : "";
                const submittedAt = Number(rawAttempt.submittedAt ?? now);
                db.prepare(
                  `INSERT OR IGNORE INTO shenlun_attempts (
                     id, question_key, paper_id, paper_session_id, mode, input_medium,
                     answer_text, char_count, grid_cells, elapsed_sec, scaffold_json,
                     question_hash, rubric_version, created_at, updated_at, submitted_at
                   ) VALUES (?, ?, ?, NULL, ?, 'keyboard', ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
                ).run(
                  rawAttempt.id,
                  questionKey,
                  paperId,
                  mode,
                  text,
                  text.replace(/\s+/g, "").length,
                  Number(rawAttempt.occupiedCells ?? 0),
                  Number(rawAttempt.elapsedSeconds ?? 0),
                  typeof rawAttempt.questionHash === "string" ? rawAttempt.questionHash : null,
                  typeof rawAttempt.rubricVersion === "string" ? rawAttempt.rubricVersion : null,
                  submittedAt,
                  submittedAt,
                  submittedAt,
                );
                result.importedAttempts += 1;
                count += 1;

                if (isObj(rawAttempt.pointReviews)) {
                  for (const [pointId, rawPr] of Object.entries(rawAttempt.pointReviews)) {
                    if (!isObj(rawPr) || !REVIEW_STATUS_SET.has(String(rawPr.status))) continue;
                    const mappedCause = mapLegacyCause(rawPr.cause);
                    db.prepare(
                      `INSERT OR IGNORE INTO shenlun_reviews (
                         attempt_id, question_key, item_kind, item_id, status,
                         error_causes_json, matched_quote, note, updated_at
                       ) VALUES (?, ?, 'point', ?, ?, ?, ?, ?, ?)`,
                    ).run(
                      rawAttempt.id,
                      questionKey,
                      pointId,
                      String(rawPr.status),
                      mappedCause ? JSON.stringify([mappedCause]) : null,
                      typeof rawPr.quote === "string" ? rawPr.quote : null,
                      typeof rawPr.note === "string" ? rawPr.note : null,
                      Number(rawPr.updatedAt ?? submittedAt),
                    );
                    result.importedReviews += 1;
                  }
                }

                if (isObj(rawAttempt.essayReviews)) {
                  for (const [criterionId, rawEr] of Object.entries(rawAttempt.essayReviews)) {
                    if (!isObj(rawEr) || !REVIEW_STATUS_SET.has(String(rawEr.rating))) continue;
                    db.prepare(
                      `INSERT OR IGNORE INTO shenlun_reviews (
                         attempt_id, question_key, item_kind, item_id, status,
                         error_causes_json, matched_quote, note, updated_at
                       ) VALUES (?, ?, 'essay_criterion', ?, ?, NULL, NULL, ?, ?)`,
                    ).run(
                      rawAttempt.id,
                      questionKey,
                      criterionId,
                      String(rawEr.rating),
                      typeof rawEr.note === "string" ? rawEr.note : null,
                      Number(rawEr.updatedAt ?? submittedAt),
                    );
                    result.importedReviews += 1;
                  }
                }
              }
            }
          }
        }
      } catch {
        // 坏 JSON 忽略，不阻断其它 key
      }
      markMigrated(mainKey, count);
    }

    // 2. kg:shenlun-paper:v1 (整卷会话)
    const paperKey = "kg:shenlun-paper:v1";
    if (stores[paperKey] && !existingKeys.has(paperKey)) {
      let count = 0;
      try {
        const parsed: unknown = JSON.parse(stores[paperKey]);
        if (isObj(parsed)) {
          const insertSession = (raw: unknown, completed: boolean): void => {
            if (!isObj(raw) || typeof raw.paperId !== "string") return;
            const id =
              typeof raw.sessionId === "string"
                ? raw.sessionId
                : makeId("slses_leg");
            const province = raw.paperId.startsWith("zhejiang")
              ? "zhejiang-a"
              : raw.paperId.startsWith("guangdong")
                ? "guangdong"
                : "jiangsu-a";
            db.prepare(
              `INSERT OR IGNORE INTO shenlun_paper_sessions (
                 id, paper_id, province, exam_mode, duration_limit_sec,
                 started_at, completed_at, abandoned_at
               ) VALUES (?, ?, ?, 1, 9000, ?, ?, NULL)`,
            ).run(
              id,
              raw.paperId,
              province,
              Number(raw.startedAt ?? now),
              completed ? Number(raw.completedAt ?? now) : null,
            );
            result.importedSessions += 1;
            count += 1;
          };
          if (isObj(parsed.active)) {
            for (const s of Object.values(parsed.active)) insertSession(s, false);
          }
          if (isObj(parsed.completed)) {
            for (const s of Object.values(parsed.completed)) insertSession(s, true);
          }
        }
      } catch {
        // ignore
      }
      markMigrated(paperKey, count);
    }

    // 3. kg:shenlun-annotation:v1 (材料批注)
    const annKey = "kg:shenlun-annotation:v1";
    if (stores[annKey] && !existingKeys.has(annKey)) {
      let count = 0;
      try {
        const parsed: unknown = JSON.parse(stores[annKey]);
        if (isObj(parsed) && isObj(parsed.byScope)) {
          for (const [scopeKey, list] of Object.entries(parsed.byScope)) {
            if (!Array.isArray(list)) continue;
            const paperId = scopeKey.split("/")[0] ?? "unknown";
            for (const item of list) {
              if (!isObj(item) || typeof item.id !== "string") continue;
              const quote = typeof item.quote === "string" ? item.quote : "";
              if (!quote) continue;
              db.prepare(
                `INSERT OR IGNORE INTO shenlun_annotations (
                   id, question_key, paper_id, material_id, paragraph_id,
                   start_offset, end_offset, quote, tag, refined_phrase,
                   starred, created_at, updated_at
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
              ).run(
                item.id,
                scopeKey,
                paperId,
                typeof item.materialId === "string" ? item.materialId : "m1",
                typeof item.paragraphId === "string" ? item.paragraphId : "m1-p1",
                Number(item.start ?? 0),
                Number(item.end ?? quote.length),
                quote,
                mapLegacyTag(item.tag ?? item.kind),
                typeof item.note === "string" && item.note.trim().length > 0
                  ? item.note.trim()
                  : null,
                Number(item.createdAt ?? now),
                Number(item.updatedAt ?? now),
              );
              result.importedAnnotations += 1;
              count += 1;
            }
          }
        }
      } catch {
        // ignore
      }
      markMigrated(annKey, count);
    }

    // 4. kg:shenlun-essay-outline:v1 (大作文提纲合并入草稿 scaffold_json)
    const outlineKey = "kg:shenlun-essay-outline:v1";
    if (stores[outlineKey] && !existingKeys.has(outlineKey)) {
      let count = 0;
      try {
        const parsed: unknown = JSON.parse(stores[outlineKey]);
        if (isObj(parsed) && isObj(parsed.outlines)) {
          for (const [questionKey, outline] of Object.entries(parsed.outlines)) {
            if (!isObj(outline)) continue;
            const paperId = questionKey.split("/")[0] ?? "unknown";
            const scaffold = JSON.stringify({ essayOutline: outline });
            const existingDraft = db
              .prepare(
                `SELECT id FROM shenlun_attempts WHERE question_key = ? AND mode = 'draft' LIMIT 1`,
              )
              .get(questionKey) as { id?: string } | undefined;
            if (existingDraft?.id) {
              db.prepare(
                `UPDATE shenlun_attempts SET scaffold_json = COALESCE(scaffold_json, ?), updated_at = ? WHERE id = ?`,
              ).run(scaffold, now, existingDraft.id);
            } else {
              db.prepare(
                `INSERT OR IGNORE INTO shenlun_attempts (
                   id, question_key, paper_id, paper_session_id, mode, input_medium,
                   answer_text, char_count, grid_cells, elapsed_sec, scaffold_json,
                   question_hash, rubric_version, created_at, updated_at, submitted_at
                 ) VALUES (?, ?, ?, NULL, 'draft', 'keyboard', '', 0, 0, 0, ?, NULL, NULL, ?, ?, NULL)`,
              ).run(
                `legacy_outline_${questionKey}`,
                questionKey,
                paperId,
                scaffold,
                Number(outline.updatedAt ?? now),
                Number(outline.updatedAt ?? now),
              );
            }
            count += 1;
          }
        }
      } catch {
        // ignore
      }
      markMigrated(outlineKey, count);
    }

    // 5. kg:tutorial:v1:shenlun-fangfa (方法论阅读进度 → lesson_progress)
    const methodKey = "kg:tutorial:v1:shenlun-fangfa";
    if (stores[methodKey] && !existingKeys.has(methodKey)) {
      let count = 0;
      try {
        const parsed: unknown = JSON.parse(stores[methodKey]);
        if (isObj(parsed) && isObj(parsed.pages)) {
          for (const [lessonId, pageState] of Object.entries(parsed.pages)) {
            if (!isObj(pageState)) continue;
            const read = pageState.read === true || Number(pageState.readPercent ?? 0) >= 85;
            const pct = Math.min(100, Math.max(0, Math.round(Number(pageState.readPercent ?? (read ? 100 : 0)))));
            const ts = Number(pageState.lastVisitedAt ?? now);
            db.prepare(
              `INSERT OR IGNORE INTO lesson_progress (
                 course_key, lesson_id, status, read_percent, bookmarked,
                 last_visited_at, methods_read_at, mastered_at
               ) VALUES ('shenlun-fangfa', ?, ?, ?, ?, ?, ?, NULL)`,
            ).run(
              lessonId,
              read ? "methods_read" : "unstarted",
              pct,
              pageState.bookmarked === true ? 1 : 0,
              ts,
              read ? ts : null,
            );
            result.importedMethodLessons += 1;
            count += 1;
          }
        }
      } catch {
        // ignore
      }
      markMigrated(methodKey, count);
    }

    // 其余已弃用旧 key 直接标记已迁移（避免反复检测）
    for (const retiredKey of [
      "kg:shenlun-hub:v1:errors",
      "kg:shenlun-hub:v1:plan",
      "kg:shenlun-hub:v1:target",
      "kg:shenlun-template:v1",
      "kg:shenlun-essay-train:v1",
      "kg:shenlun-method-workbench:v1",
      "kg:shenlun-method-guide:v1",
      "kg:shenlun-queue:v1",
      "kg:shenlun-material-view:v1",
      "kg:shenlun-draft-handoff:v1",
    ]) {
      if (stores[retiredKey] && !existingKeys.has(retiredKey)) {
        markMigrated(retiredKey, 0);
      }
    }

    return result;
  });
}
