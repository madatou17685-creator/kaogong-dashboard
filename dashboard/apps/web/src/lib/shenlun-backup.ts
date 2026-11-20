/**
 * 申论本机数据备份（M62.2，纯函数）
 *
 * 导出 9 个 key；导入时先由调用方快照当前数据，再按「保留较新」合并。
 * 不 import `window` / `node:fs`；读写由组件负责。
 */
import {
  emptyShenlunProgress,
  mergeShenlunProgress,
  parseShenlunProgress,
  type ShenlunProgressV1,
} from "./shenlun-learning.ts";
import {
  emptyShenlunPaperSessions,
  mergeShenlunPaperSessions,
  parseShenlunPaperSessions,
  type ShenlunPaperSessionV1,
} from "./shenlun-paper-session.ts";
import {
  emptyShenlunHubErrors,
  emptyShenlunHubPlan,
  parseShenlunHubErrors,
  parseShenlunHubPlan,
  type ShenlunHubErrorEntry,
  type ShenlunHubErrorsV1,
  type ShenlunHubPlanV1,
} from "./shenlun-hub-storage.ts";
import {
  parseShenlunAnnotations,
  type ShenlunAnnotation,
  type ShenlunAnnotationV1,
} from "./shenlun-annotation.ts";
import {
  createEmptyShenlunEssayOutlineStore,
  parseShenlunEssayOutlineStore,
  type ShenlunEssayOutline,
  type ShenlunEssayOutlineStore,
} from "./shenlun-essay-outline.ts";
import {
  parseShenlunTemplateStore,
  type ShenlunSavedTemplate,
  type ShenlunTemplateDraft,
  type ShenlunTemplateStoreV1,
} from "./shenlun-template.ts";
import {
  parseShenlunEssayTrainStore,
  type ShenlunEssayTrainAttempt,
  type ShenlunEssayTrainEntry,
  type ShenlunEssayTrainStoreV1,
  type ShenlunEssayTrainStepRecord,
} from "./shenlun-essay-train.ts";
import {
  parseShenlunWorkbenchStore,
  type ShenlunWorkbenchStoreV1,
} from "./shenlun-method-workbench-learning.ts";

export const SHENLUN_BACKUP_SCHEMA_VERSION = 1;
export const SHENLUN_BACKUP_KIND = "shenlun-backup";

export const SHENLUN_BACKUP_KEYS = [
  "kg:shenlun:v1",
  "kg:shenlun-paper:v1",
  "kg:shenlun-hub:v1:errors",
  "kg:shenlun-hub:v1:plan",
  "kg:shenlun-annotation:v1",
  "kg:shenlun-essay-outline:v1",
  "kg:shenlun-template:v1",
  "kg:shenlun-essay-train:v1",
  "kg:shenlun-method-workbench:v1",
] as const;

export type ShenlunBackupKey = (typeof SHENLUN_BACKUP_KEYS)[number];

export interface ShenlunBackupEnvelope {
  schemaVersion: typeof SHENLUN_BACKUP_SCHEMA_VERSION;
  kind: typeof SHENLUN_BACKUP_KIND;
  exportedAt: string;
  stores: Partial<Record<ShenlunBackupKey, unknown>>;
}

export interface ShenlunBackupMergeResult {
  stores: Record<string, string>;
  summary: Record<string, number>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asRecordString(value: unknown): string | null {
  return isRecord(value) ? JSON.stringify(value) : null;
}

/** 读取当前 9 个 key，生成可下载的备份信封。 */
export function createShenlunBackup(
  read: (key: string) => string | null,
  exportedAt: string = new Date().toISOString(),
): ShenlunBackupEnvelope {
  const stores: Partial<Record<ShenlunBackupKey, unknown>> = {};
  for (const key of SHENLUN_BACKUP_KEYS) {
    const raw = read(key);
    if (!raw) continue;
    try {
      stores[key] = JSON.parse(raw);
    } catch {
      stores[key] = raw;
    }
  }
  return {
    schemaVersion: SHENLUN_BACKUP_SCHEMA_VERSION,
    kind: SHENLUN_BACKUP_KIND,
    exportedAt,
    stores,
  };
}

export function parseShenlunBackup(
  raw: string,
):
  | { ok: true; envelope: ShenlunBackupEnvelope }
  | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return {
      ok: false,
      error: `不是合法 JSON（${error instanceof Error ? error.message : String(error)}）`,
    };
  }
  if (!isRecord(parsed)) return { ok: false, error: "备份必须是对象" };
  if (parsed.kind !== SHENLUN_BACKUP_KIND) {
    return { ok: false, error: "不是申论备份文件（kind 不匹配）" };
  }
  if (parsed.schemaVersion !== SHENLUN_BACKUP_SCHEMA_VERSION) {
    return { ok: false, error: "备份版本不受支持" };
  }
  if (!isRecord(parsed.stores)) return { ok: false, error: "备份缺少 stores" };
  return {
    ok: true,
    envelope: {
      schemaVersion: SHENLUN_BACKUP_SCHEMA_VERSION,
      kind: SHENLUN_BACKUP_KIND,
      exportedAt:
        typeof parsed.exportedAt === "string" ? parsed.exportedAt : "",
      stores: parsed.stores as Partial<Record<ShenlunBackupKey, unknown>>,
    },
  };
}

function mergeErrorEntries(
  left: ShenlunHubErrorEntry | undefined,
  right: ShenlunHubErrorEntry,
): ShenlunHubErrorEntry {
  if (!left) return { ...right };
  const later = right.lastAt >= left.lastAt ? right : left;
  return {
    errorCode: later.errorCode,
    cause: later.cause ?? left.cause ?? right.cause,
    note: later.note || left.note || right.note,
    occurrences: Math.max(left.occurrences, right.occurrences),
    firstAt: Math.min(left.firstAt, right.firstAt),
    lastAt: Math.max(left.lastAt, right.lastAt),
  };
}

function mergeHubErrors(
  left: ShenlunHubErrorsV1,
  right: ShenlunHubErrorsV1,
): ShenlunHubErrorsV1 {
  const entries: ShenlunHubErrorsV1["entries"] = { ...left.entries };
  for (const [key, entry] of Object.entries(right.entries)) {
    entries[key] = mergeErrorEntries(entries[key], entry);
  }
  return { schemaVersion: 1, entries };
}

function mergeHubPlan(
  left: ShenlunHubPlanV1,
  right: ShenlunHubPlanV1,
): ShenlunHubPlanV1 {
  const completed: ShenlunHubPlanV1["completed"] = { ...left.completed };
  for (const [key, entry] of Object.entries(right.completed)) {
    const existing = completed[key];
    completed[key] = existing
      ? { completedAt: Math.min(existing.completedAt, entry.completedAt) }
      : { ...entry };
  }
  return { schemaVersion: 1, completed };
}

function mergeAnnotations(
  left: ShenlunAnnotationV1,
  right: ShenlunAnnotationV1,
): ShenlunAnnotationV1 {
  const questions: ShenlunAnnotationV1["questions"] = {};
  const questionKeys = new Set([
    ...Object.keys(left.questions),
    ...Object.keys(right.questions),
  ]);
  for (const questionKey of questionKeys) {
    const byId = new Map<string, ShenlunAnnotation>();
    for (const annotation of [
      ...(left.questions[questionKey] ?? []),
      ...(right.questions[questionKey] ?? []),
    ]) {
      const existing = byId.get(annotation.annotationId);
      if (!existing || annotation.updatedAt >= existing.updatedAt) {
        byId.set(annotation.annotationId, annotation);
      }
    }
    const list = [...byId.values()]
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(-200);
    if (list.length > 0) questions[questionKey] = list;
  }
  return { schemaVersion: 1, questions };
}

function mergeOutlines(
  left: ShenlunEssayOutlineStore,
  right: ShenlunEssayOutlineStore,
): ShenlunEssayOutlineStore {
  const outlines: Record<string, ShenlunEssayOutline> = { ...left.outlines };
  for (const [key, outline] of Object.entries(right.outlines)) {
    const existing = outlines[key];
    if (!existing || outline.updatedAt >= existing.updatedAt) {
      outlines[key] = { ...outline };
    }
  }
  return { schemaVersion: 1, outlines };
}

function mergeTemplates(
  left: ShenlunTemplateStoreV1,
  right: ShenlunTemplateStoreV1,
): ShenlunTemplateStoreV1 {
  const drafts: Record<string, ShenlunTemplateDraft> = { ...left.drafts };
  for (const [key, draft] of Object.entries(right.drafts)) {
    const existing = drafts[key];
    if (!existing || draft.updatedAt >= existing.updatedAt) {
      drafts[key] = { ...draft };
    }
  }
  const savedById = new Map<string, ShenlunSavedTemplate>();
  for (const template of [...left.saved, ...right.saved]) {
    const existing = savedById.get(template.id);
    if (!existing) {
      savedById.set(template.id, { ...template });
      continue;
    }
    const later =
      template.updatedAt >= existing.updatedAt ? template : existing;
    savedById.set(template.id, {
      ...later,
      useCount: Math.max(existing.useCount, template.useCount),
      createdAt: Math.min(existing.createdAt, template.createdAt),
    });
  }
  return { schemaVersion: 1, drafts, saved: [...savedById.values()] };
}

function mergeStep(
  left: ShenlunEssayTrainStepRecord | undefined,
  right: ShenlunEssayTrainStepRecord | undefined,
): ShenlunEssayTrainStepRecord | undefined {
  if (!left) return right;
  if (!right) return left;
  const later = right.at >= left.at ? right : left;
  return { ...later, passed: left.passed || right.passed };
}

function mergeTrainEntry(
  left: ShenlunEssayTrainEntry,
  right: ShenlunEssayTrainEntry,
): ShenlunEssayTrainEntry {
  const attemptsById = new Map<string, ShenlunEssayTrainAttempt>();
  for (const attempt of [...left.attempts, ...right.attempts]) {
    const existing = attemptsById.get(attempt.id);
    if (!existing || attempt.createdAt >= existing.createdAt) {
      attemptsById.set(attempt.id, attempt);
    }
  }
  const attempts = [...attemptsById.values()]
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(-10);
  const useRightDraft = right.draftUpdatedAt >= left.draftUpdatedAt;
  return {
    step1: mergeStep(left.step1, right.step1),
    step2: mergeStep(left.step2, right.step2),
    step3: mergeStep(left.step3, right.step3),
    draft: useRightDraft ? right.draft : left.draft,
    draftUpdatedAt: Math.max(left.draftUpdatedAt, right.draftUpdatedAt),
    attempts,
  };
}

function mergeTrain(
  left: ShenlunEssayTrainStoreV1,
  right: ShenlunEssayTrainStoreV1,
): ShenlunEssayTrainStoreV1 {
  const entries: ShenlunEssayTrainStoreV1["entries"] = { ...left.entries };
  for (const [key, entry] of Object.entries(right.entries)) {
    const existing = entries[key];
    entries[key] = existing ? mergeTrainEntry(existing, entry) : { ...entry };
  }
  return { schemaVersion: 1, entries };
}

function mergeProgressStore(
  currentRaw: string | null,
  incoming: unknown,
): ShenlunProgressV1 {
  const current = currentRaw
    ? parseShenlunProgress(currentRaw)
    : emptyShenlunProgress();
  const incomingRaw = asRecordString(incoming);
  const next = incomingRaw ? parseShenlunProgress(incomingRaw) : emptyShenlunProgress();
  return mergeShenlunProgress(current, next);
}

function mergePaperStore(
  currentRaw: string | null,
  incoming: unknown,
): ShenlunPaperSessionV1 {
  const current = currentRaw
    ? parseShenlunPaperSessions(currentRaw)
    : emptyShenlunPaperSessions();
  const incomingRaw = asRecordString(incoming);
  const next = incomingRaw
    ? parseShenlunPaperSessions(incomingRaw)
    : emptyShenlunPaperSessions();
  return mergeShenlunPaperSessions(current, next);
}

function mergeHubErrorStore(
  currentRaw: string | null,
  incoming: unknown,
): ShenlunHubErrorsV1 {
  const current = currentRaw
    ? parseShenlunHubErrors(currentRaw)
    : emptyShenlunHubErrors();
  const incomingRaw = asRecordString(incoming);
  const next = incomingRaw
    ? parseShenlunHubErrors(incomingRaw)
    : emptyShenlunHubErrors();
  return mergeHubErrors(current, next);
}

function mergeHubPlanStore(
  currentRaw: string | null,
  incoming: unknown,
): ShenlunHubPlanV1 {
  const current = currentRaw ? parseShenlunHubPlan(currentRaw) : emptyShenlunHubPlan();
  const incomingRaw = asRecordString(incoming);
  const next = incomingRaw
    ? parseShenlunHubPlan(incomingRaw)
    : emptyShenlunHubPlan();
  return mergeHubPlan(current, next);
}

function mergeAnnotationStore(
  currentRaw: string | null,
  incoming: unknown,
): ShenlunAnnotationV1 {
  const current = parseShenlunAnnotations(currentRaw);
  const incomingRaw = asRecordString(incoming);
  const next = incomingRaw
    ? parseShenlunAnnotations(incomingRaw)
    : { schemaVersion: 1 as const, questions: {} };
  return mergeAnnotations(current, next);
}

function mergeOutlineStore(
  currentRaw: string | null,
  incoming: unknown,
): ShenlunEssayOutlineStore {
  const current = parseShenlunEssayOutlineStore(currentRaw);
  const incomingRaw = asRecordString(incoming);
  const next = incomingRaw
    ? parseShenlunEssayOutlineStore(incomingRaw)
    : createEmptyShenlunEssayOutlineStore();
  return mergeOutlines(current, next);
}

function mergeTemplateStore(
  currentRaw: string | null,
  incoming: unknown,
): ShenlunTemplateStoreV1 {
  const current = parseShenlunTemplateStore(currentRaw);
  const incomingRaw = asRecordString(incoming);
  const next = incomingRaw
    ? parseShenlunTemplateStore(incomingRaw)
    : parseShenlunTemplateStore(null);
  return mergeTemplates(current, next);
}

function mergeTrainStore(
  currentRaw: string | null,
  incoming: unknown,
): ShenlunEssayTrainStoreV1 {
  const current = parseShenlunEssayTrainStore(currentRaw);
  const incomingRaw = asRecordString(incoming);
  const next = incomingRaw
    ? parseShenlunEssayTrainStore(incomingRaw)
    : parseShenlunEssayTrainStore(null);
  return mergeTrain(current, next);
}

function mergeWorkbenchStore(
  currentRaw: string | null,
  incoming: unknown,
): ShenlunWorkbenchStoreV1 {
  const current = parseShenlunWorkbenchStore(currentRaw).store;
  const incomingRaw =
    typeof incoming === "string"
      ? incoming
      : incoming === null
        ? null
        : JSON.stringify(incoming);
  const next = parseShenlunWorkbenchStore(incomingRaw).store;
  const workbenches: ShenlunWorkbenchStoreV1["workbenches"] = {
    ...current.workbenches,
  };
  for (const [questionKey, state] of Object.entries(next.workbenches)) {
    const existing = workbenches[questionKey];
    if (!existing || state.updatedAt >= existing.updatedAt) {
      workbenches[questionKey] = state;
    }
  }
  return { schemaVersion: 1, workbenches };
}

/**
 * 合并一个 key；返回可直接写回 localStorage 的字符串。
 * 未识别的 key 原样返回（调用方应只遍历 SHENLUN_BACKUP_KEYS）。
 */
export function mergeShenlunBackupKey(
  key: ShenlunBackupKey,
  currentRaw: string | null,
  incoming: unknown,
): string {
  switch (key) {
    case "kg:shenlun:v1":
      return JSON.stringify(mergeProgressStore(currentRaw, incoming));
    case "kg:shenlun-paper:v1":
      return JSON.stringify(mergePaperStore(currentRaw, incoming));
    case "kg:shenlun-hub:v1:errors":
      return JSON.stringify(mergeHubErrorStore(currentRaw, incoming));
    case "kg:shenlun-hub:v1:plan":
      return JSON.stringify(mergeHubPlanStore(currentRaw, incoming));
    case "kg:shenlun-annotation:v1":
      return JSON.stringify(mergeAnnotationStore(currentRaw, incoming));
    case "kg:shenlun-essay-outline:v1":
      return JSON.stringify(mergeOutlineStore(currentRaw, incoming));
    case "kg:shenlun-template:v1":
      return JSON.stringify(mergeTemplateStore(currentRaw, incoming));
    case "kg:shenlun-essay-train:v1":
      return JSON.stringify(mergeTrainStore(currentRaw, incoming));
    case "kg:shenlun-method-workbench:v1":
      return JSON.stringify(mergeWorkbenchStore(currentRaw, incoming));
  }
}

/** 预览备份里每个 store 的条目数，不写盘。 */
export function summarizeShenlunBackup(
  envelope: ShenlunBackupEnvelope,
): Record<string, number> {
  const summary: Record<string, number> = {};
  for (const key of SHENLUN_BACKUP_KEYS) {
    const value = envelope.stores[key];
    if (value === undefined) continue;
    if (key === "kg:shenlun:v1" && isRecord(value)) {
      summary[key] = Object.keys(
        isRecord(value.attempts) ? value.attempts : {},
      ).length;
    } else if (key === "kg:shenlun-method-workbench:v1" && isRecord(value)) {
      summary[key] = Object.keys(
        isRecord(value.workbenches) ? value.workbenches : {},
      ).length;
    } else if (isRecord(value)) {
      const field =
        "entries" in value
          ? value.entries
          : "questions" in value
            ? value.questions
            : "outlines" in value
              ? value.outlines
              : "drafts" in value
                ? value.drafts
                : "completed" in value
                  ? value.completed
                  : null;
      summary[key] = isRecord(field) ? Object.keys(field).length : 1;
    } else {
      summary[key] = 1;
    }
  }
  return summary;
}
