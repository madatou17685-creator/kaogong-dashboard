import { isRecord } from "./api-params.ts";
import { isShenlunTrackFilter } from "./shenlun2-types.ts";

export const LEARNING_MIN_TIMESTAMP_MS = Date.UTC(2020, 0, 1);
export const LEARNING_MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;
export const LEARNING_MAX_COUNT = 100_000;

export const VALID_SHENLUN_PREF_KEYS = new Set<string>([
  "province",
  "arsenal_stars",
  "arsenal_mastered",
  "arsenal_srs",
  "drills_done",
  "drills_essay_outlines",
  "exam_session_pauses",
]);

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export function validateShenlunPref(
  key: string | null,
  value: unknown,
): ValidationResult<unknown> {
  if (!key || !VALID_SHENLUN_PREF_KEYS.has(key)) {
    return { ok: false, error: "无效或未允许的 pref key" };
  }
  if (value === undefined) {
    return { ok: false, error: `${key} 缺少 value` };
  }
  if (key === "province") {
    if (!isShenlunTrackFilter(value)) {
      return { ok: false, error: "province 必须为合法考区筛选值" };
    }
    return { ok: true, value };
  }
  if (
    key === "arsenal_stars" ||
    key === "arsenal_mastered" ||
    key === "drills_done"
  ) {
    if (!Array.isArray(value)) {
      return { ok: false, error: `${key} 必须为数组` };
    }
    return { ok: true, value };
  }
  if (
    key === "arsenal_srs" ||
    key === "drills_essay_outlines" ||
    key === "exam_session_pauses"
  ) {
    if (!isRecord(value)) {
      return { ok: false, error: `${key} 必须为对象映射` };
    }
    return { ok: true, value };
  }
  return { ok: true, value };
}

export function parseOptionalTimestampMs(
  raw: unknown,
  nowMs: number = Date.now(),
): ValidationResult<number | undefined> {
  if (raw === undefined || raw === null) {
    return { ok: true, value: undefined };
  }
  if (
    typeof raw !== "number" ||
    !Number.isFinite(raw) ||
    !Number.isInteger(raw)
  ) {
    return { ok: false, error: "at 必须为整数毫秒时间戳" };
  }
  if (
    raw < LEARNING_MIN_TIMESTAMP_MS ||
    raw > nowMs + LEARNING_MAX_FUTURE_SKEW_MS
  ) {
    return { ok: false, error: "at 时间戳超出合理范围" };
  }
  return { ok: true, value: raw };
}

export function parseNonNegativeInt(
  raw: unknown,
  field: string,
  max: number = LEARNING_MAX_COUNT,
): ValidationResult<number> {
  if (
    typeof raw !== "number" ||
    !Number.isFinite(raw) ||
    !Number.isInteger(raw) ||
    raw < 0 ||
    raw > max
  ) {
    return { ok: false, error: `${field} 必须为 0–${max} 的非负整数` };
  }
  return { ok: true, value: raw };
}

export function parseOptionalNonNegativeInt(
  raw: unknown,
  field: string,
  max: number = LEARNING_MAX_COUNT,
): ValidationResult<number | undefined> {
  if (raw === undefined || raw === null) {
    return { ok: true, value: undefined };
  }
  return parseNonNegativeInt(raw, field, max);
}

export function parseNonNegativeFinite(
  raw: unknown,
  field: string,
): ValidationResult<number> {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) {
    return { ok: false, error: `${field} 必须为非负有限数值` };
  }
  return { ok: true, value: raw };
}

export function parseOptionalNonNegativeFinite(
  raw: unknown,
  field: string,
): ValidationResult<number | undefined> {
  if (raw === undefined || raw === null) {
    return { ok: true, value: undefined };
  }
  return parseNonNegativeFinite(raw, field);
}

export function parseOptionalPositiveFinite(
  raw: unknown,
  field: string,
): ValidationResult<number | undefined> {
  if (raw === undefined || raw === null) {
    return { ok: true, value: undefined };
  }
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) {
    return { ok: false, error: `${field} 必须为正有限数值` };
  }
  return { ok: true, value: raw };
}

export function parseOptionalBoundedFinite(
  raw: unknown,
  field: string,
  min: number,
  max: number,
): ValidationResult<number | undefined> {
  if (raw === undefined || raw === null) {
    return { ok: true, value: undefined };
  }
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < min || raw > max) {
    return { ok: false, error: `${field} 必须在 ${min}–${max} 范围内` };
  }
  return { ok: true, value: raw };
}

export interface ValidatedDrillRunMetrics {
  size: number;
  correct: number;
  durationMs: number;
  chapter: number | null;
  at: number;
}

export function validateDrillRunMetrics(
  rawRun: Record<string, unknown>,
  nowMs: number = Date.now(),
): ValidationResult<ValidatedDrillRunMetrics> {
  const size = parseNonNegativeInt(rawRun.size, "size");
  if (!size.ok) return size;
  const correct = parseNonNegativeInt(rawRun.correct, "correct", size.value);
  if (!correct.ok) {
    return { ok: false, error: "correct 必须为 0–size 的非负整数" };
  }
  const durationMs = parseNonNegativeFinite(rawRun.durationMs, "durationMs");
  if (!durationMs.ok) return durationMs;
  const chapter = parseOptionalNonNegativeInt(rawRun.chapter, "chapter", 1000);
  if (!chapter.ok) return chapter;
  const at = parseOptionalTimestampMs(rawRun.at, nowMs);
  if (!at.ok) return at;
  return {
    ok: true,
    value: {
      size: size.value,
      correct: correct.value,
      durationMs: durationMs.value,
      chapter: chapter.value ?? null,
      at: at.value ?? nowMs,
    },
  };
}

export interface ValidatedSuansuanRunMetrics {
  itemCount: number;
  answeredCount: number;
  correctCount: number;
  activeMs: number;
  at: number;
}

export function validateSuansuanRunMetrics(
  rawRun: Record<string, unknown>,
  nowMs: number = Date.now(),
): ValidationResult<ValidatedSuansuanRunMetrics> {
  const itemCount = parseNonNegativeInt(rawRun.itemCount, "itemCount");
  if (!itemCount.ok) return itemCount;
  const answeredCount = parseNonNegativeInt(
    rawRun.answeredCount,
    "answeredCount",
    itemCount.value,
  );
  if (!answeredCount.ok) {
    return {
      ok: false,
      error: "answeredCount 必须为 0–itemCount 的非负整数",
    };
  }
  const correctCount = parseNonNegativeInt(
    rawRun.correctCount,
    "correctCount",
    answeredCount.value,
  );
  if (!correctCount.ok) {
    return {
      ok: false,
      error: "correctCount 必须为 0–answeredCount 的非负整数",
    };
  }
  const activeMs = parseNonNegativeFinite(rawRun.activeMs, "activeMs");
  if (!activeMs.ok) return activeMs;
  const at = parseOptionalTimestampMs(rawRun.at, nowMs);
  if (!at.ok) return at;
  return {
    ok: true,
    value: {
      itemCount: itemCount.value,
      answeredCount: answeredCount.value,
      correctCount: correctCount.value,
      activeMs: activeMs.value,
      at: at.value ?? nowMs,
    },
  };
}
