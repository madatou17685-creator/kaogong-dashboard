import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "./db.ts";
import { LEARNING_DAY_MS as DAY_MS, hasTable } from "./learning-common.ts";
import type { SuansuanRunRecord, SuansuanSummary } from "./learning-types.ts";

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
