/**
 * 申论大作文方法训练 · 本机存储（M29）
 *
 * 口径：
 *  - 只存训练步骤、写作草稿与训练提交，不是正式 attempt；
 *  - 不写 kg:shenlun:v1，不进题库正确率 / 预测分；
 *  - 坏数据一律回退空态，不阻塞页面；
 *  - 每题最多保留最近 10 次训练提交，单篇最多 20000 字符。
 */
import {
  SHENLUN_ESSAY_ROLE_KEYS,
  checkShenlunEssayStep1,
  checkShenlunEssayStep2,
  checkShenlunEssayStep3,
  type ShenlunEssayDrill,
  type ShenlunEssayRoleKey,
} from "@kg/tutorial/shenlun-essay-drills";

export const SHENLUN_ESSAY_TRAIN_STORAGE_KEY = "kg:shenlun-essay-train:v1";
export const SHENLUN_ESSAY_TRAIN_SCHEMA_VERSION = 1;
export const SHENLUN_ESSAY_TRAIN_MAX_ATTEMPTS = 10;
export const SHENLUN_ESSAY_TRAIN_MAX_TEXT = 20000;

export const SHENLUN_ESSAY_TRAIN_EVALUATIONS = [
  "correct",
  "partial",
  "wrong",
] as const;
export type ShenlunEssayTrainEvaluation =
  | (typeof SHENLUN_ESSAY_TRAIN_EVALUATIONS)[number]
  | "";

export type ShenlunEssayTrainStepKey = "step1" | "step2" | "step3";

export interface ShenlunEssayTrainStepRecord {
  /** 第 1/3 步的选择下标 */
  choice?: number;
  /** 第 2 步的圈选结果 */
  roles?: Partial<Record<ShenlunEssayRoleKey, number[]>>;
  /** 曾经答对即置 true；错题另按最近一次 payload 计算 */
  passed: boolean;
  at: number;
}

export interface ShenlunEssayTrainAttempt {
  id: string;
  text: string;
  wordCount: number;
  evaluation: ShenlunEssayTrainEvaluation;
  createdAt: number;
}

export interface ShenlunEssayTrainEntry {
  step1?: ShenlunEssayTrainStepRecord;
  step2?: ShenlunEssayTrainStepRecord;
  step3?: ShenlunEssayTrainStepRecord;
  draft: string;
  draftUpdatedAt: number;
  attempts: ShenlunEssayTrainAttempt[];
}

export interface ShenlunEssayTrainStoreV1 {
  schemaVersion: typeof SHENLUN_ESSAY_TRAIN_SCHEMA_VERSION;
  entries: Record<string, ShenlunEssayTrainEntry>;
}

export interface ShenlunEssayTrainWrongItem {
  questionKey: string;
  year: number;
  steps: ShenlunEssayTrainStepKey[];
}

export interface ShenlunEssayTrainRedoItem {
  questionKey: string;
  year: number;
}

export interface ShenlunEssayTrainStats {
  total: number;
  done: number;
  wrongCount: number;
  written: number;
  redoCount: number;
  attempts: number;
  byTheme: Array<{ themeType: string; total: number; done: number }>;
  wrong: ShenlunEssayTrainWrongItem[];
  redo: ShenlunEssayTrainRedoItem[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function clampText(value: string): string {
  return value.length > SHENLUN_ESSAY_TRAIN_MAX_TEXT
    ? value.slice(0, SHENLUN_ESSAY_TRAIN_MAX_TEXT)
    : value;
}

function parseEvaluation(value: unknown): ShenlunEssayTrainEvaluation {
  return typeof value === "string" &&
    (SHENLUN_ESSAY_TRAIN_EVALUATIONS as readonly string[]).includes(value)
    ? (value as ShenlunEssayTrainEvaluation)
    : "";
}

function parseRoles(
  value: unknown,
): Partial<Record<ShenlunEssayRoleKey, number[]>> | undefined {
  if (!isRecord(value)) return undefined;
  const roles: Partial<Record<ShenlunEssayRoleKey, number[]>> = {};
  for (const key of SHENLUN_ESSAY_ROLE_KEYS) {
    const raw = value[key];
    if (!Array.isArray(raw)) continue;
    const indices = Array.from(
      new Set(
        raw.filter(
          (item): item is number =>
            typeof item === "number" && Number.isInteger(item) && item >= 0,
        ),
      ),
    ).sort((left, right) => left - right);
    roles[key] = indices;
  }
  return roles;
}

function parseStep(
  value: unknown,
): ShenlunEssayTrainStepRecord | undefined {
  if (!isRecord(value)) return undefined;
  const record: ShenlunEssayTrainStepRecord = {
    passed: value.passed === true,
    at: asNumber(value.at),
  };
  if (
    typeof value.choice === "number" &&
    Number.isInteger(value.choice) &&
    value.choice >= 0
  ) {
    record.choice = value.choice;
  }
  const roles = parseRoles(value.roles);
  if (roles) record.roles = roles;
  return record;
}

function parseAttempt(value: unknown): ShenlunEssayTrainAttempt | null {
  if (!isRecord(value)) return null;
  const text = clampText(asString(value.text));
  if (!text.trim()) return null;
  return {
    id: asString(value.id) || `attempt-${asNumber(value.createdAt)}`,
    text,
    wordCount:
      typeof value.wordCount === "number" && Number.isFinite(value.wordCount)
        ? value.wordCount
        : countShenlunEssayWords(text),
    evaluation: parseEvaluation(value.evaluation),
    createdAt: asNumber(value.createdAt),
  };
}

function parseEntry(value: unknown): ShenlunEssayTrainEntry | null {
  if (!isRecord(value)) return null;
  const attempts: ShenlunEssayTrainAttempt[] = [];
  if (Array.isArray(value.attempts)) {
    for (const item of value.attempts) {
      const attempt = parseAttempt(item);
      if (attempt) attempts.push(attempt);
    }
  }
  return {
    step1: parseStep(value.step1),
    step2: parseStep(value.step2),
    step3: parseStep(value.step3),
    draft: clampText(asString(value.draft)),
    draftUpdatedAt: asNumber(value.draftUpdatedAt),
    attempts: attempts.slice(-SHENLUN_ESSAY_TRAIN_MAX_ATTEMPTS),
  };
}

export function createEmptyShenlunEssayTrainStore(): ShenlunEssayTrainStoreV1 {
  return {
    schemaVersion: SHENLUN_ESSAY_TRAIN_SCHEMA_VERSION,
    entries: {},
  };
}

export function parseShenlunEssayTrainStore(
  raw: string | null,
): ShenlunEssayTrainStoreV1 {
  if (!raw) return createEmptyShenlunEssayTrainStore();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return createEmptyShenlunEssayTrainStore();
  }
  if (!isRecord(parsed)) return createEmptyShenlunEssayTrainStore();
  if (parsed.schemaVersion !== SHENLUN_ESSAY_TRAIN_SCHEMA_VERSION) {
    return createEmptyShenlunEssayTrainStore();
  }
  const entries: Record<string, ShenlunEssayTrainEntry> = {};
  if (isRecord(parsed.entries)) {
    for (const [key, value] of Object.entries(parsed.entries)) {
      const entry = parseEntry(value);
      if (key && entry) entries[key] = entry;
    }
  }
  return {
    schemaVersion: SHENLUN_ESSAY_TRAIN_SCHEMA_VERSION,
    entries,
  };
}

export function serializeShenlunEssayTrainStore(
  store: ShenlunEssayTrainStoreV1,
): string {
  return JSON.stringify(store);
}

export function countShenlunEssayWords(text: string): number {
  return Array.from((text ?? "").replace(/\s+/gu, "")).length;
}

export function readShenlunEssayTrainEntry(
  store: ShenlunEssayTrainStoreV1,
  questionKey: string,
): ShenlunEssayTrainEntry | null {
  return store.entries[questionKey] ?? null;
}

function entryOrEmpty(
  entry: ShenlunEssayTrainEntry | null,
): ShenlunEssayTrainEntry {
  return (
    entry ?? {
      draft: "",
      draftUpdatedAt: 0,
      attempts: [],
    }
  );
}

function withEntry(
  store: ShenlunEssayTrainStoreV1,
  questionKey: string,
  entry: ShenlunEssayTrainEntry,
): ShenlunEssayTrainStoreV1 {
  return {
    ...store,
    entries: { ...store.entries, [questionKey]: entry },
  };
}

export function recordShenlunEssayTrainStep(
  store: ShenlunEssayTrainStoreV1,
  questionKey: string,
  step: ShenlunEssayTrainStepKey,
  payload: { choice?: number; roles?: Partial<Record<ShenlunEssayRoleKey, number[]>> },
  correct: boolean,
  now = Date.now(),
): ShenlunEssayTrainStoreV1 {
  const entry = entryOrEmpty(readShenlunEssayTrainEntry(store, questionKey));
  const previous = entry[step];
  const record: ShenlunEssayTrainStepRecord = {
    passed: previous?.passed === true || correct,
    at: now,
  };
  if (typeof payload.choice === "number") record.choice = payload.choice;
  if (payload.roles) record.roles = payload.roles;
  return withEntry(store, questionKey, { ...entry, [step]: record });
}

export function saveShenlunEssayTrainDraft(
  store: ShenlunEssayTrainStoreV1,
  questionKey: string,
  text: string,
  now = Date.now(),
): ShenlunEssayTrainStoreV1 {
  const entry = entryOrEmpty(readShenlunEssayTrainEntry(store, questionKey));
  return withEntry(store, questionKey, {
    ...entry,
    draft: clampText(text),
    draftUpdatedAt: now,
  });
}

export function submitShenlunEssayTrainAttempt(
  store: ShenlunEssayTrainStoreV1,
  questionKey: string,
  text: string,
  options: { id?: string; now?: number } = {},
): { store: ShenlunEssayTrainStoreV1; attempt: ShenlunEssayTrainAttempt | null } {
  const now = options.now ?? Date.now();
  const clamped = clampText(text);
  if (!clamped.trim()) return { store, attempt: null };
  const entry = entryOrEmpty(readShenlunEssayTrainEntry(store, questionKey));
  const attempt: ShenlunEssayTrainAttempt = {
    id:
      options.id ??
      `train-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    text: clamped,
    wordCount: countShenlunEssayWords(clamped),
    evaluation: "",
    createdAt: now,
  };
  const attempts = [...entry.attempts, attempt].slice(
    -SHENLUN_ESSAY_TRAIN_MAX_ATTEMPTS,
  );
  return {
    store: withEntry(store, questionKey, {
      ...entry,
      draft: clamped,
      draftUpdatedAt: now,
      attempts,
    }),
    attempt,
  };
}

export function evaluateShenlunEssayTrainAttempt(
  store: ShenlunEssayTrainStoreV1,
  questionKey: string,
  evaluation: ShenlunEssayTrainEvaluation,
  options: { attemptId?: string; now?: number } = {},
): ShenlunEssayTrainStoreV1 {
  if (
    evaluation !== "" &&
    !(SHENLUN_ESSAY_TRAIN_EVALUATIONS as readonly string[]).includes(evaluation)
  ) {
    return store;
  }
  const entry = readShenlunEssayTrainEntry(store, questionKey);
  if (!entry || entry.attempts.length === 0) return store;
  const targetId = options.attemptId ?? entry.attempts[entry.attempts.length - 1]?.id;
  const attempts = entry.attempts.map((attempt) =>
    attempt.id === targetId ? { ...attempt, evaluation } : attempt,
  );
  return withEntry(store, questionKey, { ...entry, attempts });
}

export function clearShenlunEssayTrainDraft(
  store: ShenlunEssayTrainStoreV1,
  questionKey: string,
  now = Date.now(),
): ShenlunEssayTrainStoreV1 {
  const entry = entryOrEmpty(readShenlunEssayTrainEntry(store, questionKey));
  return withEntry(store, questionKey, {
    ...entry,
    draft: "",
    draftUpdatedAt: now,
  });
}

export function latestShenlunEssayTrainAttempt(
  entry: ShenlunEssayTrainEntry | null,
): ShenlunEssayTrainAttempt | null {
  if (!entry || entry.attempts.length === 0) return null;
  return entry.attempts[entry.attempts.length - 1] ?? null;
}

export function latestShenlunEssayTrainStepCorrect(
  entry: ShenlunEssayTrainEntry | null,
  drill: ShenlunEssayDrill,
  step: ShenlunEssayTrainStepKey,
): boolean | null {
  const record = entry?.[step];
  if (!record) return null;
  if (step === "step1") {
    return typeof record.choice === "number"
      ? checkShenlunEssayStep1(drill, record.choice)
      : null;
  }
  if (step === "step3") {
    return typeof record.choice === "number"
      ? checkShenlunEssayStep3(drill, record.choice)
      : null;
  }
  return record.roles ? checkShenlunEssayStep2(drill, record.roles).correct : null;
}

export function buildShenlunEssayTrainStats(
  store: ShenlunEssayTrainStoreV1,
  drills: readonly ShenlunEssayDrill[],
): ShenlunEssayTrainStats {
  const byTheme = new Map<string, { themeType: string; total: number; done: number }>();
  const wrong: ShenlunEssayTrainWrongItem[] = [];
  const redo: ShenlunEssayTrainRedoItem[] = [];
  let done = 0;
  let written = 0;
  let attempts = 0;

  for (const drill of drills) {
    const entry = readShenlunEssayTrainEntry(store, drill.questionKey);
    const passedSteps = (["step1", "step2", "step3"] as const).filter(
      (step) => entry?.[step]?.passed === true,
    );
    const isDone = passedSteps.length === 3;
    if (isDone) done += 1;

    const theme = byTheme.get(drill.themeType) ?? {
      themeType: drill.themeType,
      total: 0,
      done: 0,
    };
    theme.total += 1;
    if (isDone) theme.done += 1;
    byTheme.set(drill.themeType, theme);

    const failedSteps = (["step1", "step2", "step3"] as const).filter(
      (step) => latestShenlunEssayTrainStepCorrect(entry, drill, step) === false,
    );
    if (failedSteps.length > 0) {
      wrong.push({
        questionKey: drill.questionKey,
        year: drill.year,
        steps: failedSteps,
      });
    }

    if (entry && entry.attempts.length > 0) {
      written += 1;
      attempts += entry.attempts.length;
      const latest = latestShenlunEssayTrainAttempt(entry);
      if (latest?.evaluation === "wrong") {
        redo.push({ questionKey: drill.questionKey, year: drill.year });
      }
    }
  }

  return {
    total: drills.length,
    done,
    wrongCount: wrong.length,
    written,
    redoCount: redo.length,
    attempts,
    byTheme: [...byTheme.values()].sort((left, right) =>
      left.themeType.localeCompare(right.themeType, "zh-CN"),
    ),
    wrong: wrong.sort((left, right) => left.year - right.year),
    redo: redo.sort((left, right) => left.year - right.year),
  };
}
