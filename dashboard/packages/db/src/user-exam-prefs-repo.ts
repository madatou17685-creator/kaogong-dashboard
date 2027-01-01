import type { DatabaseSync } from "node:sqlite";
import { withTransaction } from "./db.ts";
import { getExamPreset, type ExamPresetId } from "./exam-presets-pure.ts";
import { hasTable } from "./learning-common.ts";
import { isValidExamDate } from "./queries/blueprint-edit.ts";

export interface UserExamPrefsRecord {
  presetKey: ExamPresetId | null;
  examDate: string | null;
  targetScore: number | null;
  updatedAt: number;
}

export interface UpsertUserExamPrefsInput {
  presetKey?: ExamPresetId | string | null;
  examDate?: string | null;
  targetScore?: number | null;
  at?: number;
}

interface RawUserExamPrefsRow {
  id: number;
  preset_key: string | null;
  exam_date: string | null;
  target_score: number | null;
  updated_at: number;
}

function normalizePresetKey(value: string | null): ExamPresetId | null {
  if (value === null) return null;
  const preset = getExamPreset(value.trim());
  return preset ? preset.id : null;
}

function normalizeExamDate(value: string | null): string | null {
  if (value === null) return null;
  const trimmed = value.trim();
  if (trimmed === "") return null;
  return isValidExamDate(trimmed) ? trimmed : null;
}

function normalizeTargetScore(value: number | null): number | null {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < 0 || value > 200) return null;
  return Math.round(value * 100) / 100;
}

/**
 * 读取本机用户考情配置（learning.db Schema v12）。
 * 旧库尚无 user_exam_prefs 表或尚未设置时返回 null。
 */
export function getUserExamPrefs(
  db: DatabaseSync,
): UserExamPrefsRecord | null {
  if (!hasTable(db, "user_exam_prefs")) return null;
  const row = db
    .prepare(
      `SELECT id, preset_key, exam_date, target_score, updated_at
       FROM user_exam_prefs
       WHERE id = 1
       LIMIT 1`,
    )
    .get() as RawUserExamPrefsRow | undefined;
  if (!row) return null;
  return {
    presetKey: normalizePresetKey(row.preset_key),
    examDate: normalizeExamDate(row.exam_date),
    targetScore: normalizeTargetScore(row.target_score),
    updatedAt: Number(row.updated_at),
  };
}

/**
 * 局部更新本机用户考情配置：未传入的字段保留原值，传入 null 显式清空。
 */
export function upsertUserExamPrefs(
  db: DatabaseSync,
  input: UpsertUserExamPrefsInput,
): UserExamPrefsRecord {
  const at = input.at ?? Date.now();

  if (input.presetKey !== undefined && input.presetKey !== null) {
    if (!getExamPreset(input.presetKey.trim())) {
      throw new Error(`未知考情预设：${input.presetKey}`);
    }
  }
  if (input.examDate !== undefined && input.examDate !== null) {
    const trimmed = input.examDate.trim();
    if (trimmed !== "" && !isValidExamDate(trimmed)) {
      throw new Error(`非法考期格式：${input.examDate}`);
    }
  }
  if (input.targetScore !== undefined && input.targetScore !== null) {
    if (
      typeof input.targetScore !== "number" ||
      !Number.isFinite(input.targetScore) ||
      input.targetScore < 0 ||
      input.targetScore > 200
    ) {
      throw new Error(`非法目标分：${String(input.targetScore)}`);
    }
  }

  let saved: UserExamPrefsRecord | null = null;
  withTransaction(db, () => {
    const existing = getUserExamPrefs(db);
    const nextPresetKey =
      input.presetKey !== undefined
        ? normalizePresetKey(input.presetKey)
        : (existing?.presetKey ?? null);
    const nextExamDate =
      input.examDate !== undefined
        ? normalizeExamDate(input.examDate)
        : (existing?.examDate ?? null);
    const nextTargetScore =
      input.targetScore !== undefined
        ? normalizeTargetScore(input.targetScore)
        : (existing?.targetScore ?? null);

    db.prepare(
      `INSERT INTO user_exam_prefs (id, preset_key, exam_date, target_score, updated_at)
       VALUES (1, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         preset_key = excluded.preset_key,
         exam_date = excluded.exam_date,
         target_score = excluded.target_score,
         updated_at = excluded.updated_at`,
    ).run(nextPresetKey, nextExamDate, nextTargetScore, at);

    saved = {
      presetKey: nextPresetKey,
      examDate: nextExamDate,
      targetScore: nextTargetScore,
      updatedAt: at,
    };
  });

  if (!saved) {
    throw new Error("保存用户考情配置失败");
  }
  return saved;
}
