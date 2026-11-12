/**
 * 申论学习中心本机存储（M19.1）
 *
 * 两个独立 key，均为 schema v1，与 `kg:shenlun:v1`、`kg:tutorial:v1:*` 隔离：
 *  - `kg:shenlun-hub:v1:errors`：错因勾选、归因与复发计数
 *  - `kg:shenlun-hub:v1:plan`：4 周计划完成勾选
 *
 * 本文件只做 schema、容错解析与不可变更新；不读 localStorage、不接 UI。
 * 坏 JSON / 坏字段逐条回退，不清空其他有效记录。
 */
import {
  SHENLUN_ERROR_CAUSES,
  type ShenlunErrorCause,
} from "./shenlun-learning.ts";
import { isActiveShenlunErrorCode } from "@kg/tutorial/shenlun-fangfa/checklists";

export const SHENLUN_HUB_ERRORS_STORAGE_KEY = "kg:shenlun-hub:v1:errors";
export const SHENLUN_HUB_PLAN_STORAGE_KEY = "kg:shenlun-hub:v1:plan";
export const SHENLUN_HUB_SCHEMA_VERSION = 1;
export const SHENLUN_HUB_PLAN_WEEKS = [1, 2, 3, 4] as const;

export interface ShenlunHubErrorEntry {
  /** A1..A4 / B1..B4 / C1..C5 / D1..D4 / E1..E2 / F1..F3 / G1..G4 / H1..H4 */
  errorCode: string;
  cause: ShenlunErrorCause | null;
  note: string;
  /** 同一 errorCode 的累计记录次数；≥2 标「复发」，≥3 标「顽固」 */
  occurrences: number;
  firstAt: number;
  lastAt: number;
}

export interface ShenlunHubErrorsV1 {
  schemaVersion: 1;
  /** key = `${paperId}/${questionId}/${errorCode}` */
  entries: Record<string, ShenlunHubErrorEntry>;
}

export interface ShenlunHubErrorInput {
  errorCode: string;
  cause?: ShenlunErrorCause | null;
  note?: string;
}

export interface ShenlunHubPlanEntry {
  completedAt: number;
}

export interface ShenlunHubPlanV1 {
  schemaVersion: 1;
  /** key = `w${week}/${itemId}`，如 "w1/slm-02"；week 固定 1..4 */
  completed: Record<string, ShenlunHubPlanEntry>;
}

export function emptyShenlunHubErrors(): ShenlunHubErrorsV1 {
  return { schemaVersion: SHENLUN_HUB_SCHEMA_VERSION, entries: {} };
}

export function emptyShenlunHubPlan(): ShenlunHubPlanV1 {
  return { schemaVersion: SHENLUN_HUB_SCHEMA_VERSION, completed: {} };
}

export function shenlunHubErrorKey(
  paperId: string,
  questionId: string,
  errorCode: string,
): string {
  return `${paperId}/${questionId}/${errorCode}`;
}

export function shenlunHubPlanKey(week: number, itemId: string): string {
  return `w${week}/${itemId}`;
}

/**
 * 按卷过滤错因记录（M31）。
 *
 * key 为 `${paperId}/${questionId}/${errorCode}`；只保留精确 paperId，
 * 防止浙江视图读到江苏记录，反之亦然。返回新对象，不改原 store。
 */
export function filterShenlunHubErrorsByPaper(
  errors: ShenlunHubErrorsV1,
  paperId: string,
): ShenlunHubErrorsV1 {
  const prefix = `${paperId}/`;
  const entries = Object.fromEntries(
    Object.entries(errors.entries).filter(([key]) => key.startsWith(prefix)),
  );
  return { schemaVersion: errors.schemaVersion, entries };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function positiveInt(value: unknown): number | null {
  const number = finiteNumber(value);
  if (number === null || !Number.isInteger(number) || number < 1) return null;
  return number;
}

function isErrorCause(value: unknown): value is ShenlunErrorCause {
  return (
    typeof value === "string" &&
    (SHENLUN_ERROR_CAUSES as readonly string[]).includes(value)
  );
}

export function parseShenlunHubErrors(
  raw: string | null,
): ShenlunHubErrorsV1 {
  if (!raw) return emptyShenlunHubErrors();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptyShenlunHubErrors();
  }
  if (!isRecord(parsed) || parsed.schemaVersion !== SHENLUN_HUB_SCHEMA_VERSION) {
    return emptyShenlunHubErrors();
  }

  const entries: Record<string, ShenlunHubErrorEntry> = {};
  if (isRecord(parsed.entries)) {
    for (const [key, value] of Object.entries(parsed.entries)) {
      if (!isRecord(value)) continue;
      const trimmedKey = key.trim();
      const parts = trimmedKey.split("/");
      if (
        parts.length !== 3 ||
        parts.some((part) => part.trim().length === 0)
      ) {
        continue;
      }
      const errorCode =
        typeof value.errorCode === "string" ? value.errorCode.trim() : "";
      if (
        errorCode.length === 0 ||
        parts[2] !== errorCode ||
        !isActiveShenlunErrorCode(errorCode)
      ) {
        continue;
      }
      const occurrences = positiveInt(value.occurrences);
      const firstAt = finiteNumber(value.firstAt);
      const lastAt = finiteNumber(value.lastAt);
      if (occurrences === null || firstAt === null || lastAt === null) {
        continue;
      }
      entries[trimmedKey] = {
        errorCode,
        cause: isErrorCause(value.cause) ? value.cause : null,
        note: typeof value.note === "string" ? value.note : "",
        occurrences,
        firstAt,
        lastAt,
      };
    }
  }

  return { schemaVersion: SHENLUN_HUB_SCHEMA_VERSION, entries };
}

/**
 * 记录一次错因（M19.1 旧语义）：新建 =1，已存在 = 再计一次。
 *
 * M19.5 起 UI 不再直接用它表达复发；新增 record / update / confirm 三个函数，
 * 把「首次记录」「只改归因备注」「再次确认复发」分开。保留此函数仅为兼容旧测试。
 */
export function upsertShenlunHubError(
  store: ShenlunHubErrorsV1,
  key: string,
  input: ShenlunHubErrorInput,
  at: number = Date.now(),
): ShenlunHubErrorsV1 {
  const trimmedKey = key.trim();
  const errorCode = input.errorCode.trim();
  if (
    trimmedKey.length === 0 ||
    errorCode.length === 0 ||
    !isActiveShenlunErrorCode(errorCode)
  ) {
    return store;
  }

  const previous = store.entries[trimmedKey];
  const next: ShenlunHubErrorEntry = previous
    ? {
        errorCode,
        cause: input.cause !== undefined ? input.cause : previous.cause,
        note: input.note !== undefined ? input.note : previous.note,
        occurrences: previous.occurrences + 1,
        firstAt: previous.firstAt,
        lastAt: at,
      }
    : {
        errorCode,
        cause: input.cause ?? null,
        note: input.note ?? "",
        occurrences: 1,
        firstAt: at,
        lastAt: at,
      };

  return {
    ...store,
    entries: { ...store.entries, [trimmedKey]: next },
  };
}

export type ShenlunHubErrorSeverity = "initial" | "recurring" | "stubborn";

export const SHENLUN_HUB_ERROR_SEVERITY_LABELS: Record<
  ShenlunHubErrorSeverity,
  string
> = {
  initial: "初现",
  recurring: "复发",
  stubborn: "顽固",
};

export function getShenlunHubErrorSeverity(
  occurrences: number,
): ShenlunHubErrorSeverity {
  if (!Number.isFinite(occurrences) || occurrences <= 1) return "initial";
  if (occurrences === 2) return "recurring";
  return "stubborn";
}

/**
 * 首次勾选：新建 occurrences=1。
 * 已存在时只更新归因/备注，不累加、不改 firstAt/lastAt。
 * H2 与未知编号在纯函数层直接拒绝。
 */
export function recordShenlunHubError(
  store: ShenlunHubErrorsV1,
  key: string,
  input: ShenlunHubErrorInput,
  at: number = Date.now(),
): ShenlunHubErrorsV1 {
  const trimmedKey = key.trim();
  const errorCode = input.errorCode.trim();
  if (
    trimmedKey.length === 0 ||
    errorCode.length === 0 ||
    !isActiveShenlunErrorCode(errorCode)
  ) {
    return store;
  }

  const previous = store.entries[trimmedKey];
  if (previous) {
    return updateShenlunHubErrorMetadata(store, trimmedKey, {
      ...(input.cause !== undefined ? { cause: input.cause } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
    });
  }

  return {
    ...store,
    entries: {
      ...store.entries,
      [trimmedKey]: {
        errorCode,
        cause: input.cause ?? null,
        note: input.note ?? "",
        occurrences: 1,
        firstAt: at,
        lastAt: at,
      },
    },
  };
}

export interface ShenlunHubErrorPatch {
  cause?: ShenlunErrorCause | null;
  note?: string;
}

/** 只改归因/备注；不改变 occurrences / firstAt / lastAt。 */
export function updateShenlunHubErrorMetadata(
  store: ShenlunHubErrorsV1,
  key: string,
  patch: ShenlunHubErrorPatch,
): ShenlunHubErrorsV1 {
  const trimmedKey = key.trim();
  const previous = store.entries[trimmedKey];
  if (!previous) return store;

  const cause = patch.cause !== undefined ? patch.cause : previous.cause;
  const note = patch.note !== undefined ? patch.note : previous.note;
  if (cause === previous.cause && note === previous.note) return store;

  return {
    ...store,
    entries: {
      ...store.entries,
      [trimmedKey]: {
        ...previous,
        cause,
        note,
      },
    },
  };
}

/**
 * 用户明确点击「再次出现」才调用；occurrences+1、lastAt=at。
 * 改归因、改备注、切换题号都不会走到这里。
 */
export function confirmShenlunHubErrorRecurrence(
  store: ShenlunHubErrorsV1,
  key: string,
  at: number = Date.now(),
): ShenlunHubErrorsV1 {
  const trimmedKey = key.trim();
  const previous = store.entries[trimmedKey];
  if (!previous || !isActiveShenlunErrorCode(previous.errorCode)) return store;

  return {
    ...store,
    entries: {
      ...store.entries,
      [trimmedKey]: {
        ...previous,
        occurrences: previous.occurrences + 1,
        lastAt: at,
      },
    },
  };
}

export function removeShenlunHubError(
  store: ShenlunHubErrorsV1,
  key: string,
): ShenlunHubErrorsV1 {
  if (!(key in store.entries)) return store;
  const entries = { ...store.entries };
  delete entries[key];
  return { ...store, entries };
}

export function parseShenlunHubPlan(raw: string | null): ShenlunHubPlanV1 {
  if (!raw) return emptyShenlunHubPlan();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptyShenlunHubPlan();
  }
  if (!isRecord(parsed) || parsed.schemaVersion !== SHENLUN_HUB_SCHEMA_VERSION) {
    return emptyShenlunHubPlan();
  }

  const completed: Record<string, ShenlunHubPlanEntry> = {};
  if (isRecord(parsed.completed)) {
    for (const [key, value] of Object.entries(parsed.completed)) {
      if (!isRecord(value)) continue;
      const trimmedKey = key.trim();
      const match = /^w([1-4])\/(.+)$/u.exec(trimmedKey);
      if (!match || (match[2] ?? "").trim().length === 0) continue;
      const completedAt = finiteNumber(value.completedAt);
      if (completedAt === null) continue;
      completed[trimmedKey] = { completedAt };
    }
  }

  return { schemaVersion: SHENLUN_HUB_SCHEMA_VERSION, completed };
}

export function isShenlunHubPlanWeek(week: number): boolean {
  return (SHENLUN_HUB_PLAN_WEEKS as readonly number[]).includes(week);
}

export function setShenlunHubPlanItem(
  plan: ShenlunHubPlanV1,
  week: number,
  itemId: string,
  completed: boolean,
  at: number = Date.now(),
): ShenlunHubPlanV1 {
  if (!Number.isInteger(week) || !isShenlunHubPlanWeek(week)) return plan;
  const trimmedItemId = itemId.trim();
  if (trimmedItemId.length === 0) return plan;

  const key = shenlunHubPlanKey(week, trimmedItemId);
  if (!completed) {
    if (!(key in plan.completed)) return plan;
    const next = { ...plan.completed };
    delete next[key];
    return { ...plan, completed: next };
  }

  if (plan.completed[key]?.completedAt === at) return plan;
  return {
    ...plan,
    completed: { ...plan.completed, [key]: { completedAt: at } },
  };
}

export function isShenlunHubPlanItemComplete(
  plan: ShenlunHubPlanV1,
  week: number,
  itemId: string,
): boolean {
  return shenlunHubPlanKey(week, itemId.trim()) in plan.completed;
}

export function countShenlunHubPlanCompleted(
  plan: ShenlunHubPlanV1,
  week?: number,
): number {
  const keys = Object.keys(plan.completed);
  if (week === undefined) return keys.length;
  return keys.filter((key) => key.startsWith(`w${week}/`)).length;
}
