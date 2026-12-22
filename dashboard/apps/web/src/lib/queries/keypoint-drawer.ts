import "server-only";

import type { DatabaseSync } from "node:sqlite";
import {
  countWrongQuestionSetsByPrefix,
  getActiveWrongQuestionPathSets,
  getKeypointHistory,
  pickWeakSiblings,
} from "@kg/db";
import type { KeypointPriorityRow } from "@kg/db";
import { buildKeypointAdvice } from "@/lib/keypoint-advice";
import type {
  KeypointDrawerItem,
  KeypointSibling,
} from "@/lib/keypoint-drawer";

/**
 * 抽屉数据（T4.4）：一次批量算好，客户端零请求。
 *
 * 查询次数固定为 2（不随行数增长）：
 *   1. keypoint_stats ⋈ report_snapshots，IN (全部叶子 id) 取走势；
 *   2. wrong_questions 逐条取 full_path，在 JS 里做前缀计数。
 * 其余（先验、缺口、同模块 Top3、建议动作）都复用已算好的叶子行。
 *
 * 这里对全部叶子预算，而不是只算当前页 20 行：抽屉内可以连续切换到
 * 页外的兄弟考点，提前算好才能保证「切换不关闭、不发请求」。
 */
export function buildKeypointDrawerItems(
  db: DatabaseSync,
  rows: readonly KeypointPriorityRow[],
): KeypointDrawerItem[] {
  const history = getKeypointHistory(
    db,
    rows.map((row) => row.keypointId),
  );
  const wrongPathSets = getActiveWrongQuestionPathSets(db);

  return rows.map((row) => {
    const siblings: KeypointSibling[] = pickWeakSiblings(rows, row, 3).map(
      (sibling) => ({
        keypointId: sibling.keypointId,
        name: sibling.name,
        gap: sibling.gap,
        n: sibling.n,
      }),
    );

    return {
      keypointId: row.keypointId,
      name: row.name,
      path: row.path,
      module: row.module,
      n: row.n,
      correct: row.correct,
      q: row.q,
      rawAccuracy: row.rawAccuracy,
      shrunkAccuracy: row.shrunkAccuracy,
      target: row.target,
      gap: row.gap,
      coverage: row.coverage,
      roi: row.roi,
      lowSample: row.lowSample,
      priorFrom: row.priorFrom,
      priorN: row.priorN,
      wrongCount: countWrongQuestionSetsByPrefix(wrongPathSets, row.path),
      trend: (history.get(row.keypointId) ?? []).map((point) => ({
        date: point.date,
        capturedAt: point.capturedAt,
        n: point.n,
        correct: point.correct,
        rawAccuracy: point.rawAccuracy,
      })),
      // 考点表只列叶子节点；保留字段让抽屉对空 children 有显式文案。
      children: [],
      siblings,
      advice: buildKeypointAdvice({
        gap: row.gap,
        n: row.n,
        correct: row.correct,
        rawAccuracy: row.rawAccuracy,
        target: row.target,
        q: row.q,
        priorFrom: row.priorFrom,
        priorN: row.priorN,
      }),
    };
  });
}
