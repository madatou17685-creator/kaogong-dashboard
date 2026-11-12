import "server-only";

import type { DatabaseSync } from "node:sqlite";
import { getRecentSessions } from "@kg/db";
import type { RecentSessionRow } from "@kg/db";

/**
 * 最近一条未完成场次。
 *
 * 既有计划页口径：优先名字带「江苏」的未完成场次，否则取最近 10 场里
 * status=0 的最新一条。总览只在 Top1 考点缺失时回退到它，不另造策略。
 */
export function readLatestIncompleteSession(
  db: DatabaseSync,
): RecentSessionRow | null {
  const recent = getRecentSessions(db, 10);
  const jiangsuIncomplete = db
    .prepare(
      `SELECT exercise_id, name, sheet_type, status, updated_time,
              score, correct_count, question_count, answer_count
         FROM sessions
        WHERE status = 0
          AND name LIKE '%江苏%'
          AND updated_time IS NOT NULL
        ORDER BY updated_time DESC, exercise_id DESC
        LIMIT 1`,
    )
    .get() as unknown as
    | {
        exercise_id: number;
        name: string;
        sheet_type: number | null;
        status: number | null;
        updated_time: number;
        score: number;
        correct_count: number;
        question_count: number;
        answer_count: number;
      }
    | undefined;

  if (jiangsuIncomplete) {
    return {
      exerciseId: jiangsuIncomplete.exercise_id,
      name: jiangsuIncomplete.name,
      sheetType: jiangsuIncomplete.sheet_type,
      status: jiangsuIncomplete.status,
      updatedTime: jiangsuIncomplete.updated_time,
      score: jiangsuIncomplete.score,
      correctCount: jiangsuIncomplete.correct_count,
      questionCount: jiangsuIncomplete.question_count,
      answerCount: jiangsuIncomplete.answer_count,
    };
  }

  return recent.find((session) => session.status === 0) ?? null;
}
