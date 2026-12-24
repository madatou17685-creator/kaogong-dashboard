import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "./db.ts";
import {
  getCourseSpeedBudgetSec,
  scheduleXingceFsrsReview,
} from "./fsrs.ts";
import {
  clampDurationMs,
  normalizeErrorTags,
  type LessonStatus,
} from "./learning-common.ts";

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
          let fsrsStateJson: string | null = null;
          let lapses = 0;
          let leech = false;
          let lastReviewAt: number | null = null;
          const speedBudgetSec = getCourseSpeedBudgetSec(courseKey);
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
              const next = scheduleXingceFsrsReview({
                prevStreak: streak,
                prevDueAt: dueAt,
                prevFsrsStateJson: fsrsStateJson,
                prevLapses: lapses,
                prevLeech: leech,
                prevLastReviewAt: lastReviewAt,
                correct: item.correct,
                choice: item.choice,
                durationMs: item.durationMs,
                speedBudgetSec,
                at: item.at,
              });
              streak = next.streak;
              dueAt = next.dueAt;
              fsrsStateJson = next.fsrsStateJson;
              lapses = next.lapses;
              leech = next.leech;
              lastReviewAt = item.at;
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
               due_at, streak, first_attempt_untraceable,
               fsrs_state_json, lapses, leech
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
            fsrsStateJson,
            lapses,
            leech ? 1 : 0,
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
