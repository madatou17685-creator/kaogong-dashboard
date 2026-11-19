/**
 * 申论整卷会话（M24.6，纯函数，客户端安全）
 *
 * 独立 key `kg:shenlun-paper:v1`，不写 `kg:shenlun:v1` 的 attempt 字段。
 * 只记录“一次连续整卷练习”的开始 / 最后题目 / 完成时间；
 * 覆盖判定由 attempts 的 submittedAt + 当前 questionHash/rubricVersion 计算。
 */
import type { ShenlunProgressV1 } from "./shenlun-learning.ts";

export const SHENLUN_PAPER_SESSION_KEY = "kg:shenlun-paper:v1";
export const SHENLUN_PAPER_SESSION_SCHEMA_VERSION = 1;

export interface ShenlunPaperActiveSession {
  sessionId: string;
  paperId: string;
  startedAt: number;
  lastQuestionId: string | null;
}

export interface ShenlunPaperCompletedSession {
  sessionId: string;
  paperId: string;
  startedAt: number;
  completedAt: number;
}

export interface ShenlunPaperSessionV1 {
  schemaVersion: 1;
  active: Record<string, ShenlunPaperActiveSession>;
  completed: Record<string, ShenlunPaperCompletedSession>;
}

export interface ShenlunPaperQuestionIdentity {
  questionKey: string;
  questionHash: string;
  rubricVersion: string;
}

export interface ShenlunPaperSessionCoverage {
  session: ShenlunPaperActiveSession | null;
  coveredQuestionKeys: readonly string[];
  covered: number;
  total: number;
  nextQuestionKey: string | null;
  nextQuestionId: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

export function emptyShenlunPaperSessions(): ShenlunPaperSessionV1 {
  return {
    schemaVersion: SHENLUN_PAPER_SESSION_SCHEMA_VERSION,
    active: {},
    completed: {},
  };
}

/**
 * 解析整卷会话。
 * - 坏 JSON / 非 v1 返回空态；
 * - 空 paperId/sessionId、坏时间、completedAt < startedAt 逐条丢弃；
 * - 不抛错，不阻塞题库/作答页。
 */
export function parseShenlunPaperSessions(
  raw: string | null,
): ShenlunPaperSessionV1 {
  if (!raw) return emptyShenlunPaperSessions();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptyShenlunPaperSessions();
  }
  if (!isRecord(parsed) || parsed.schemaVersion !== SHENLUN_PAPER_SESSION_SCHEMA_VERSION) {
    return emptyShenlunPaperSessions();
  }

  const active: Record<string, ShenlunPaperActiveSession> = {};
  if (isRecord(parsed.active)) {
    for (const entry of Object.values(parsed.active)) {
      if (!isRecord(entry)) continue;
      const sessionId = nonEmptyString(entry.sessionId);
      const paperId = nonEmptyString(entry.paperId);
      const startedAt = finiteNumber(entry.startedAt);
      if (!sessionId || !paperId || startedAt === null || startedAt <= 0) {
        continue;
      }
      active[paperId] = {
        sessionId,
        paperId,
        startedAt,
        lastQuestionId: nonEmptyString(entry.lastQuestionId),
      };
    }
  }

  const completed: Record<string, ShenlunPaperCompletedSession> = {};
  if (isRecord(parsed.completed)) {
    for (const entry of Object.values(parsed.completed)) {
      if (!isRecord(entry)) continue;
      const sessionId = nonEmptyString(entry.sessionId);
      const paperId = nonEmptyString(entry.paperId);
      const startedAt = finiteNumber(entry.startedAt);
      const completedAt = finiteNumber(entry.completedAt);
      if (
        !sessionId ||
        !paperId ||
        startedAt === null ||
        startedAt <= 0 ||
        completedAt === null ||
        completedAt < startedAt
      ) {
        continue;
      }
      completed[paperId] = { sessionId, paperId, startedAt, completedAt };
    }
  }

  return {
    schemaVersion: SHENLUN_PAPER_SESSION_SCHEMA_VERSION,
    active,
    completed,
  };
}

/**
 * 合并两份整卷会话（跨标签页 / 导入备份）：
 * - active 按 paperId 取 startedAt 较新者，lastQuestionId 取非空者；
 * - completed 按 paperId 取 completedAt 较新者；
 * - 若 completed.completedAt >= active.startedAt，说明该卷已在另一处完成，删除旧 active。
 */
export function mergeShenlunPaperSessions(
  left: ShenlunPaperSessionV1,
  right: ShenlunPaperSessionV1,
): ShenlunPaperSessionV1 {
  const active: Record<string, ShenlunPaperActiveSession> = {};
  for (const [paperId, session] of Object.entries(left.active)) {
    active[paperId] = { ...session };
  }
  for (const [paperId, session] of Object.entries(right.active)) {
    const existing = active[paperId];
    if (!existing) {
      active[paperId] = { ...session };
      continue;
    }
    const base = session.startedAt >= existing.startedAt ? session : existing;
    const other = base === session ? existing : session;
    active[paperId] = {
      ...base,
      lastQuestionId: base.lastQuestionId ?? other.lastQuestionId,
    };
  }

  const completed: Record<string, ShenlunPaperCompletedSession> = {};
  for (const [paperId, session] of Object.entries(left.completed)) {
    completed[paperId] = { ...session };
  }
  for (const [paperId, session] of Object.entries(right.completed)) {
    const existing = completed[paperId];
    if (!existing || session.completedAt >= existing.completedAt) {
      completed[paperId] = { ...session };
    }
  }

  for (const paperId of Object.keys(completed)) {
    const activeSession = active[paperId];
    const completedSession = completed[paperId];
    if (
      activeSession &&
      completedSession &&
      completedSession.completedAt >= activeSession.startedAt
    ) {
      delete active[paperId];
    }
  }

  return {
    schemaVersion: SHENLUN_PAPER_SESSION_SCHEMA_VERSION,
    active,
    completed,
  };
}

/** 开始整卷：已有 active 时由 UI 先确认覆盖；本函数只负责写入新会话。 */
export function startPaperSession(
  store: ShenlunPaperSessionV1,
  paperId: string,
  now: number,
): ShenlunPaperSessionV1 {
  if (paperId.trim().length === 0 || !Number.isFinite(now) || now <= 0) {
    return store;
  }
  return {
    ...store,
    active: {
      ...store.active,
      [paperId]: {
        sessionId: `${paperId}-${now}`,
        paperId,
        startedAt: now,
        lastQuestionId: null,
      },
    },
  };
}

/** 只更新最后作答题目；不存在 active 时不创建。 */
export function touchPaperSession(
  store: ShenlunPaperSessionV1,
  paperId: string,
  questionId: string,
): ShenlunPaperSessionV1 {
  const session = store.active[paperId];
  if (!session || questionId.trim().length === 0) return store;
  if (session.lastQuestionId === questionId) return store;
  return {
    ...store,
    active: {
      ...store.active,
      [paperId]: { ...session, lastQuestionId: questionId },
    },
  };
}

/** 放弃 active 会话：只删 active，保留 completed 与作答记录。 */
export function abandonPaperSession(
  store: ShenlunPaperSessionV1,
  paperId: string,
): ShenlunPaperSessionV1 {
  if (!store.active[paperId]) return store;
  const active = { ...store.active };
  delete active[paperId];
  return { ...store, active };
}

/** 把 active 移入 completed；没有 active（含重复完成）时原样返回。 */
export function completePaperSession(
  store: ShenlunPaperSessionV1,
  paperId: string,
  now: number,
): ShenlunPaperSessionV1 {
  const session = store.active[paperId];
  if (!session) return store;
  if (!Number.isFinite(now) || now < session.startedAt) return store;
  const active = { ...store.active };
  delete active[paperId];
  return {
    ...store,
    active,
    completed: {
      ...store.completed,
      [paperId]: {
        sessionId: session.sessionId,
        paperId,
        startedAt: session.startedAt,
        completedAt: now,
      },
    },
  };
}

/**
 * 本次会话覆盖：只算当前版本 attempt，且 submittedAt >= session.startedAt。
 * stale（旧 questionHash/rubricVersion）不计入本次会话。
 */
export function getShenlunPaperSessionCoverage({
  sessions,
  paperId,
  questions,
  progress,
}: {
  sessions: ShenlunPaperSessionV1;
  paperId: string;
  questions: readonly ShenlunPaperQuestionIdentity[];
  progress: ShenlunProgressV1;
}): ShenlunPaperSessionCoverage {
  const session = sessions.active[paperId] ?? null;
  if (!session) {
    return {
      session: null,
      coveredQuestionKeys: [],
      covered: 0,
      total: questions.length,
      nextQuestionKey: questions[0]?.questionKey ?? null,
      nextQuestionId: questions[0]?.questionKey.split("/")[1] ?? null,
    };
  }

  const coveredQuestionKeys = questions
    .filter((question) => {
      const attempts = progress.attempts[question.questionKey] ?? [];
      return attempts.some(
        (attempt) =>
          attempt.submittedAt >= session.startedAt &&
          attempt.questionHash === question.questionHash &&
          attempt.rubricVersion === question.rubricVersion,
      );
    })
    .map((question) => question.questionKey);
  const coveredSet = new Set(coveredQuestionKeys);
  const next = questions.find(
    (question) => !coveredSet.has(question.questionKey),
  );

  return {
    session,
    coveredQuestionKeys,
    covered: coveredQuestionKeys.length,
    total: questions.length,
    nextQuestionKey: next?.questionKey ?? null,
    nextQuestionId: next?.questionKey.split("/")[1] ?? null,
  };
}

/** mm:ss；超过 1 小时用 h:mm:ss。 */
export function formatShenlunPaperElapsed(startedAt: number, now: number): string {
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(rest).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}
