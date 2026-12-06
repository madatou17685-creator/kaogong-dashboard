/**
 * 报告快照（T1.6）
 *
 * 流程：拉 getReport() → 压平报告树 → 单事务写 report_snapshots + 305 行
 * keypoint_stats → 同步更新 keypoint_catalog（当前大纲树）。
 *
 * 报告树与错题树的字段名不同（keypoints vs children），详见 reports.ts 注释。
 */
import type { DatabaseSync } from "node:sqlite";
import {
  flattenReportTree,
  getLatestSnapshot,
  recordSnapshot,
  upsertKeypointCatalog,
  withTransaction,
} from "@kg/db";
import type { FlatKeypoint, SnapshotMetrics } from "@kg/db";
import { getReport } from "@kg/fenbi";
import { guardReportTree, inspectReportTree } from "./payload-guards.ts";

export interface SyncReportOptions {
  verbose?: boolean;
}

export interface SyncReportResult {
  ok: boolean;
  snapshotId: number | null;
  /** 写入 keypoint_stats 的行数 */
  statRows: number;
  /** 写入 keypoint_catalog 的行数 */
  catalogRows: number;
  /** catalog 里被清理的失效节点数 */
  catalogDeleted: number;
  depthHistogram: Record<number, number>;
  /** 顶层聚合指标，便于打印与断言 */
  metrics: SnapshotMetrics | null;
  error: string | null;
}

/** getReport() 返回结构的子集（只取本任务需要的字段） */
interface TikuReportPayload {
  userId?: number;
  answerCount?: number;
  correctCount?: number;
  exerciseCount?: number;
  exerciseDay?: number;
  forecastScore?: number;
  avgForecastScore?: number;
  maxForecastScore?: number;
  fullMark?: number;
  userQuiz?: { id?: number; name?: string } | null;
  totalUserCount?: number;
  scoreRankIndex?: number;
  answerCountRankIndex?: number;
  maxAnswerCount?: number;
  keypoints?: readonly {
    id: number;
    name: string;
    answerCount?: number;
    questionCount?: number;
    correctRatio?: number;
    score?: number;
    targetCorrectRatio?: number;
    keypoints?: readonly unknown[] | null;
  }[] | null;
}

/**
 * 拉一次报告并写快照。
 *
 * Append-only：每次调用都会新增一条 report_snapshots，
 * 同一天跑多次就是多份快照（预期行为，不去重）。
 */
export async function syncReport(
  db: DatabaseSync,
  options: SyncReportOptions = {},
): Promise<SyncReportResult> {
  const empty: SyncReportResult = {
    ok: false,
    snapshotId: null,
    statRows: 0,
    catalogRows: 0,
    catalogDeleted: 0,
    depthHistogram: {},
    metrics: null,
    error: null,
  };

  const payload = await getReport();
  const r = payload?.tikuReport as TikuReportPayload | null | undefined;

  if (!r) {
    return { ...empty, error: "tikuReport 为空" };
  }

  const tree: readonly unknown[] = Array.isArray(r.keypoints) ? r.keypoints : [];
  if (r.keypoints != null && !Array.isArray(r.keypoints)) {
    return { ...empty, error: "报告树不是数组，视为接口异常，不写库" };
  }
  if (tree.length === 0) {
    // 空树说明接口异常（正常账号至少有 6 个一级模块）。
    // 不写库，避免把 0 节点快照当成真实状态。
    return { ...empty, error: "报告树为空，视为接口异常，不写库" };
  }

  // ── 形状闸门：必须在开事务之前 ────────────────────────────────────────
  // `[null]` 这类「非空但残缺」的树会让 flatten 返回 []，随后 upsertKeypointCatalog
  // 执行 `DELETE ... NOT IN ()` 清空整表，而函数仍返回 ok:true。这里提前拦住。
  const stats = inspectReportTree(tree);
  const previousCatalogCount = Number(
    (
      db.prepare("SELECT COUNT(*) AS n FROM keypoint_catalog").get() as unknown as {
        n: number;
      }
    ).n,
  );
  // 逃生口只放开「合法大幅收缩」这一条；其余四条不可绕过。
  const allowShrink = process.env.KG_ALLOW_TREE_SHRINK === "1";
  const verdict = guardReportTree(stats, previousCatalogCount, { allowShrink });
  if (!verdict.ok) {
    return {
      ...empty,
      error: `${verdict.reason}（flat=${stats.flatCount} depth0=${stats.depth0Count} catalog=${previousCatalogCount}，不写库）`,
    };
  }
  if (
    allowShrink &&
    previousCatalogCount > 0 &&
    stats.flatCount < previousCatalogCount * 0.5
  ) {
    console.warn(
      `⚠ KG_ALLOW_TREE_SHRINK=1：节点数从 ${previousCatalogCount} 降到 ${stats.flatCount}，已放行`,
    );
  }

  const flat: FlatKeypoint[] = flattenReportTree(
    tree as unknown as Parameters<typeof flattenReportTree>[0],
  );

  const metrics: SnapshotMetrics = {
    quizId: r.userQuiz?.id ?? null,
    quizName: r.userQuiz?.name ?? null,
    forecastScore: r.forecastScore ?? null,
    avgScore: r.avgForecastScore ?? null,
    maxScore: r.maxForecastScore ?? null,
    fullMark: r.fullMark ?? null,
    answerCount: r.answerCount ?? null,
    correctCount: r.correctCount ?? null,
    exerciseCount: r.exerciseCount ?? null,
    exerciseDay: r.exerciseDay ?? null,
    scoreRank: r.scoreRankIndex ?? null,
    totalUsers: r.totalUserCount ?? null,
    answerRank: r.answerCountRankIndex ?? null,
    maxAnswerCount: r.maxAnswerCount ?? null,
  };

  // 单事务：snapshot + stats + catalog 一起提交，失败整体回滚
  const written = withTransaction(db, () => {
    const snap = recordSnapshot(db, metrics, flat);
    const cat = upsertKeypointCatalog(db, flat);
    return { snap, cat };
  });

  const latest = getLatestSnapshot(db);

  if (options.verbose) {
    const tag = written.snap.deduplicated ? "（同日同状态复用，刷新 captured_at）" : "";
    console.log(`  快照 id=${written.snap.snapshotId} stats=${written.snap.rows} 行${tag}`);
    console.log(`  depth 分布: ${JSON.stringify(written.snap.depthHistogram)}`);
    console.log(
      `  catalog: 写入 ${written.cat.written} 行、清理 ${written.cat.deleted} 行`,
    );
  }

  return {
    ok: true,
    snapshotId: written.snap.snapshotId,
    statRows: written.snap.rows,
    catalogRows: written.cat.written,
    catalogDeleted: written.cat.deleted,
    depthHistogram: written.snap.depthHistogram,
    metrics: latest
      ? {
          quizId: latest.quiz_id,
          quizName: latest.quiz_name,
          forecastScore: latest.forecast_score,
          answerCount: latest.answer_count,
          correctCount: latest.correct_count,
          exerciseCount: latest.exercise_count,
          exerciseDay: latest.exercise_day,
          scoreRank: latest.score_rank,
          totalUsers: latest.total_users,
        }
      : metrics,
    error: null,
  };
}
