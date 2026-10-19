import "server-only";

import type { DatabaseSync } from "node:sqlite";
import {
  getSessionAnswers,
  getSessionById,
  getSessionChapters,
} from "@kg/db";
import type {
  SessionAnswerRow,
  SessionChapterRow,
  SessionDetailRow,
} from "@kg/db";

export interface SessionDetailData {
  session: SessionDetailRow;
  chapters: SessionChapterRow[];
  answers: SessionAnswerRow[];
}

/**
 * 单场详情取数。
 *
 * 未完成场次（status=0）不查章节/逐题，直接返回空数组；
 * 页面据此显示「该场未完成，暂无报告与逐题明细」。
 */
export function readSessionDetail(
  db: DatabaseSync,
  exerciseId: number,
): SessionDetailData | null {
  const session = getSessionById(db, exerciseId);
  if (!session) return null;

  if (session.status !== 1) {
    return { session, chapters: [], answers: [] };
  }

  return {
    session,
    chapters: getSessionChapters(db, exerciseId),
    answers: getSessionAnswers(db, exerciseId),
  };
}
