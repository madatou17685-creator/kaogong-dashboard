/**
 * 方法工作台 → 作答页 草稿 handoff（M63.6）
 *
 * - 只用 sessionStorage：同标签页跳转有效，关闭标签页即失效；
 * - 一次性消费、10 分钟 TTL、5000 字上限；
 * - 不写 kg:shenlun:v1、不生成 attempt、不进入备份信封；
 * - 纯函数接受 storage 注入，便于 node --test。
 */

export const SHENLUN_DRAFT_HANDOFF_KEY = "kg:shenlun-draft-handoff:v1";
export const SHENLUN_DRAFT_HANDOFF_TTL_MS = 10 * 60 * 1000;
export const SHENLUN_DRAFT_HANDOFF_MAX_CHARS = 5000;

export interface ShenlunDraftHandoffV1 {
  schemaVersion: 1;
  questionKey: string;
  paperId: string;
  questionId: string;
  text: string;
  source: "method-workbench";
  methodVersion?: string;
  createdAt: number;
}

export interface ShenlunDraftHandoffStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

const QUESTION_KEY_PATTERN = /^[a-z0-9-]+\/q[1-9]$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function defaultStorage(): ShenlunDraftHandoffStorage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function parseHandoff(raw: string | null): ShenlunDraftHandoffV1 | null {
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  if (parsed.schemaVersion !== 1) return null;
  if (typeof parsed.questionKey !== "string") return null;
  if (!QUESTION_KEY_PATTERN.test(parsed.questionKey)) return null;
  if (typeof parsed.paperId !== "string") return null;
  if (typeof parsed.questionId !== "string") return null;
  if (typeof parsed.text !== "string") return null;
  if (parsed.source !== "method-workbench") return null;
  if (
    parsed.methodVersion !== undefined &&
    typeof parsed.methodVersion !== "string"
  ) {
    return null;
  }
  if (typeof parsed.createdAt !== "number" || !Number.isFinite(parsed.createdAt)) {
    return null;
  }
  return {
    schemaVersion: 1,
    questionKey: parsed.questionKey,
    paperId: parsed.paperId,
    questionId: parsed.questionId,
    text: parsed.text,
    source: "method-workbench",
    ...(typeof parsed.methodVersion === "string"
      ? { methodVersion: parsed.methodVersion }
      : {}),
    createdAt: parsed.createdAt,
  };
}

/**
 * 读取并校验 handoff。
 *
 * - 题号不匹配：返回 null，但**不删除**，留给正确题目消费；
 * - 过期 / 坏数据 / 版本不匹配：删除并返回 null；
 * - 文本为空或超长：删除并返回 null。
 */
export function readShenlunDraftHandoff(
  questionKey: string,
  storage: ShenlunDraftHandoffStorage | null = defaultStorage(),
  now: number = Date.now(),
): ShenlunDraftHandoffV1 | null {
  if (!storage) return null;
  let raw: string | null = null;
  try {
    raw = storage.getItem(SHENLUN_DRAFT_HANDOFF_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;
  const parsed = parseHandoff(raw);
  if (!parsed) {
    try {
      storage.removeItem(SHENLUN_DRAFT_HANDOFF_KEY);
    } catch {
      // ignore
    }
    return null;
  }
  if (parsed.questionKey !== questionKey) return null;
  const [paperId, questionId] = questionKey.split("/");
  if (parsed.paperId !== paperId || parsed.questionId !== questionId) {
    return null;
  }
  const text = parsed.text.trim();
  if (text.length === 0 || text.length > SHENLUN_DRAFT_HANDOFF_MAX_CHARS) {
    try {
      storage.removeItem(SHENLUN_DRAFT_HANDOFF_KEY);
    } catch {
      // ignore
    }
    return null;
  }
  if (now - parsed.createdAt > SHENLUN_DRAFT_HANDOFF_TTL_MS) {
    try {
      storage.removeItem(SHENLUN_DRAFT_HANDOFF_KEY);
    } catch {
      // ignore
    }
    return null;
  }
  return { ...parsed, text };
}

export function writeShenlunDraftHandoff(
  payload: Omit<ShenlunDraftHandoffV1, "schemaVersion" | "source">,
  storage: ShenlunDraftHandoffStorage | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  if (!QUESTION_KEY_PATTERN.test(payload.questionKey)) return false;
  const text = payload.text.trim();
  if (text.length === 0 || text.length > SHENLUN_DRAFT_HANDOFF_MAX_CHARS) {
    return false;
  }
  const handoff: ShenlunDraftHandoffV1 = {
    schemaVersion: 1,
    questionKey: payload.questionKey,
    paperId: payload.paperId,
    questionId: payload.questionId,
    text,
    source: "method-workbench",
    ...(payload.methodVersion ? { methodVersion: payload.methodVersion } : {}),
    createdAt: payload.createdAt,
  };
  try {
    storage.setItem(SHENLUN_DRAFT_HANDOFF_KEY, JSON.stringify(handoff));
    return true;
  } catch {
    return false;
  }
}

export function clearShenlunDraftHandoff(
  storage: ShenlunDraftHandoffStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(SHENLUN_DRAFT_HANDOFF_KEY);
  } catch {
    // ignore
  }
}
