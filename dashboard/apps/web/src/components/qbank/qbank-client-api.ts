"use client";

import type { LearningQuestionState } from "@kg/db";

export class QbankApiError extends Error {
  status: number;
  code?: string;
  setNo?: number;
  sessionId?: string;

  constructor(
    message: string,
    meta: { status: number; code?: string; setNo?: number; sessionId?: string },
  ) {
    super(message);
    this.name = "QbankApiError";
    this.status = meta.status;
    this.code = meta.code;
    this.setNo = meta.setNo;
    this.sessionId = meta.sessionId;
  }
}

export async function postQbank(
  payload: Record<string, unknown>,
  options?: { keepalive?: boolean },
): Promise<Record<string, unknown>> {
  const res = await fetch("/api/qbank", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    ...(options?.keepalive ? { keepalive: true } : {}),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new QbankApiError(
      typeof data.error === "string" ? data.error : `请求失败 (${res.status})`,
      {
        status: res.status,
        code: typeof data.code === "string" ? data.code : undefined,
        setNo: typeof data.setNo === "number" ? data.setNo : undefined,
        sessionId:
          typeof data.sessionId === "string" ? data.sessionId : undefined,
      },
    );
  }
  return data;
}

export function emptyQbankQuestionState(
  courseKey: string,
  questionId: string,
  lessonId: string,
): LearningQuestionState {
  return {
    courseKey,
    questionId,
    lessonId,
    currentChoice: null,
    currentCorrect: null,
    currentAt: null,
    draftChoice: null,
    draftExcludedKeys: [],
    draftPayload: null,
    favorite: false,
    errorTags: [],
    dueAt: null,
    streak: 0,
    firstAttemptUntraceable: false,
    lapses: 0,
    leech: false,
    fsrsStabilityDays: null,
    fsrsDifficulty: null,
    fsrsState: null,
    attemptCount: 0,
    firstAttemptCorrect: null,
    latestAttemptCorrect: null,
    latestAttemptAt: null,
  };
}
