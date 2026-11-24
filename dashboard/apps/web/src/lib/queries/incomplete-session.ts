import "server-only";

import type { DatabaseSync } from "node:sqlite";
import { getRecentSessions, resolveExamPresetByName } from "@kg/db";
import type { RecentSessionRow } from "@kg/db";

/**
 * 最近一条未完成场次。
 *
 * 按当前 active 蓝图对应的考区关键词（如 江苏 / 浙江 / 国考）优先匹配未完成场次，
 * 否则回退到最近 10 场里 status=0 的最新一条。
 */
export function readLatestIncompleteSession(
  db: DatabaseSync,
  explicitKeywords?: readonly string[],
): RecentSessionRow | null {
  const recent = getRecentSessions(db, 10);
  let keywords = explicitKeywords;
  if (!keywords) {
    const bpRow = db
      .prepare("SELECT name FROM blueprints WHERE is_active = 1 ORDER BY id LIMIT 1")
      .get() as { name?: string } | undefined;
    keywords = resolveExamPresetByName(bpRow?.name).sessionMatchKeywords;
  }

  if (keywords.length > 0) {
    const clauses = keywords.map(() => "name LIKE ?").join(" OR ");
    const params = keywords.map((kw) => `%${kw}%`);
    const matched = db
      .prepare(
        `SELECT exercise_id, name, sheet_type, status, updated_time,
                score, correct_count, question_count, answer_count
           FROM sessions
          WHERE status = 0
            AND (${clauses})
            AND updated_time IS NOT NULL
          ORDER BY updated_time DESC, exercise_id DESC
          LIMIT 1`,
      )
      .get(...params) as unknown as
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

    if (matched) {
      return {
        exerciseId: matched.exercise_id,
        name: matched.name,
        sheetType: matched.sheet_type,
        status: matched.status,
        updatedTime: matched.updated_time,
        score: matched.score,
        correctCount: matched.correct_count,
        questionCount: matched.question_count,
        answerCount: matched.answer_count,
      };
    }
  }

  return recent.find((session) => session.status === 0) ?? null;
}
