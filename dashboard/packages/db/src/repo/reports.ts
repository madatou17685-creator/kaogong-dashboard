/**
 * 报告快照与考点树（T1.6）
 *
 * 读写分离：本文件的所有写入函数只能由 apps/collector 调用。
 *
 * ┌─────────────────────────────────────────────────────────────────────────┐
 * │ 两个独立的树，别混                                                       │
 * │                                                                         │
 * │   getReport().tikuReport.keypoints   ← 报告树，子节点字段名 keypoints     │
 * │   getWrongTree()                     ← 错题树，子节点字段名 children      │
 * │                                                                         │
 * │ 两者字段名不同（实测 2026-10-19）。写错字段名不会报错，只会静默少算节点，   │
 * │ 表现是「树只有 7 个根节点」——排查成本极高。                              │
 * └─────────────────────────────────────────────────────────────────────────┘
 *
 * 快照是 append-only：每次运行插一条新 report_snapshots + 305 行 keypoint_stats，
 * 绝不更新旧行。同一天跑两次就会有两份快照，这是预期行为（快照的意义是
 * 「某个时刻的完整状态」，去重会丢失中间状态）。
 */
import type { DatabaseSync } from "node:sqlite";

// ---------------------------------------------------------------------------
// 报告树（接口结构）
// ---------------------------------------------------------------------------

/** 报告树节点。注意子节点字段名是 keypoints（错题树是 children）。 */
export interface ReportTreeNode {
  id: number;
  name: string;
  answerCount?: number;
  questionCount?: number;
  correctRatio?: number;
  score?: number;
  targetCorrectRatio?: number;
  keypoints?: readonly ReportTreeNode[] | null;
}

/** 报告快照的聚合指标（来自 tikuReport 顶层字段） */
export interface SnapshotMetrics {
  quizId?: number | null;
  quizName?: string | null;
  forecastScore?: number | null;
  avgScore?: number | null;
  maxScore?: number | null;
  fullMark?: number | null;
  answerCount?: number | null;
  correctCount?: number | null;
  exerciseCount?: number | null;
  exerciseDay?: number | null;
  scoreRank?: number | null;
  totalUsers?: number | null;
  answerRank?: number | null;
  maxAnswerCount?: number | null;
}

// ---------------------------------------------------------------------------
// 扁平化：递归只负责产出纯数据，不碰 db
// ---------------------------------------------------------------------------

/** 一个已扁平化的报告树节点（纯数据，可直接 INSERT） */
export interface FlatKeypoint {
  keypointId: number;
  parentId: number | null;
  name: string;
  path: string;
  depth: number;
  /** 同级数组下标，0 起。接口不提供 ordinal，以数组顺序为准 */
  ordinal: number;
  answerCount: number | null;
  questionCount: number | null;
  correctRatio: number | null;
  targetRatio: number | null;
  score: number | null;
}

/**
 * 把报告树压平成数组（前序遍历，父在前、子在后）。
 *
 * 只做数据转换，不接触数据库 —— 这样「305 行 × N 个参数」的顺序
 * 只在一处（INSERT 语句）定义，不会在递归里错位。
 *
 * 实测（2026-10-19）：
 *  - 305 个节点，depth 分布 6 / 29 / 119 / 151
 *  - 305 个唯一 id，0 个重复 id，0 个重复 path
 *  - 最大深度 3
 */
export function flattenReportTree(nodes: readonly ReportTreeNode[]): FlatKeypoint[] {
  const out: FlatKeypoint[] = [];

  const walk = (
    list: readonly ReportTreeNode[],
    parentId: number | null,
    pathPrefix: string,
    depth: number,
  ): void => {
    for (let i = 0; i < list.length; i += 1) {
      const n = list[i];
      if (!n) continue;
      if (typeof n.id !== "number" || !Number.isFinite(n.id)) {
        throw new Error(
          `flattenReportTree: 节点缺少有效数字 id（path=${pathPrefix || "<root>"}[${i}]）`,
        );
      }
      const path = pathPrefix === "" ? n.name : `${pathPrefix} > ${n.name}`;

      out.push({
        keypointId: n.id,
        parentId,
        name: n.name,
        path,
        depth,
        ordinal: i,
        answerCount: n.answerCount ?? null,
        questionCount: n.questionCount ?? null,
        correctRatio: n.correctRatio ?? null,
        targetRatio: n.targetCorrectRatio ?? null,
        score: n.score ?? null,
      });

      if (n.keypoints && n.keypoints.length > 0) {
        walk(n.keypoints, n.id, path, depth + 1);
      }
    }
  };

  walk(nodes, null, "", 0);
  return out;
}

// ---------------------------------------------------------------------------
// 写入：快照 + 考点统计（单事务）
// ---------------------------------------------------------------------------

const INSERT_SNAPSHOT_SQL = `
  INSERT INTO report_snapshots (
    captured_at, quiz_id, quiz_name,
    forecast_score, avg_score, max_score, full_mark,
    answer_count, correct_count,
    exercise_count, exercise_day,
    score_rank, total_users,
    answer_rank, max_answer_count
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;

const INSERT_KEYPOINT_STAT_SQL = `
  INSERT INTO keypoint_stats (
    snapshot_id, keypoint_id, parent_id, name, path, depth,
    answer_count, correct_count, question_count,
    correct_ratio, target_ratio, score
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;

export interface InsertSnapshotResult {
  snapshotId: number;
  rows: number;
  /** depth 分布，便于与报告树比对（期望 6/29/119/151） */
  depthHistogram: Record<number, number>;
}

/**
 * 写入一次报告快照（**调用方负责开事务**）。
 *
 * 单事务写 snapshot + 全部 stats：失败整体回滚，不会留下
 * 「有 snapshot 没 stats」的空壳。
 *
 * 注意 correct_count 的来源：报告树节点**没有** correctCount 字段
 * （实测 305/305 缺失），只有 correctRatio。所以 stats 的 correct_count
 * 用 answerCount × correctRatio / 100 反算并四舍五入 —— 这是唯一的来源，
 * 不能用 questionCount 反算（那是卷面题量，口径不同）。
 */
export function insertSnapshot(
  db: DatabaseSync,
  metrics: SnapshotMetrics,
  flat: readonly FlatKeypoint[],
  capturedAt: number = Date.now(),
): InsertSnapshotResult {
  const res = db.prepare(INSERT_SNAPSHOT_SQL).run(
    capturedAt,
    metrics.quizId ?? null,
    metrics.quizName ?? null,
    metrics.forecastScore ?? null,
    metrics.avgScore ?? null,
    metrics.maxScore ?? null,
    metrics.fullMark ?? null,
    metrics.answerCount ?? null,
    metrics.correctCount ?? null,
    metrics.exerciseCount ?? null,
    metrics.exerciseDay ?? null,
    metrics.scoreRank ?? null,
    metrics.totalUsers ?? null,
    metrics.answerRank ?? null,
    metrics.maxAnswerCount ?? null,
  );

  const snapshotId = Number(res.lastInsertRowid);
  const stmt = db.prepare(INSERT_KEYPOINT_STAT_SQL);
  const depthHistogram: Record<number, number> = {};

  for (const k of flat) {
    // 报告树无 correctCount，只能由 answerCount × correctRatio 反算
    const correctCount =
      k.answerCount !== null && k.correctRatio !== null
        ? Math.round((k.answerCount * k.correctRatio) / 100)
        : null;

    stmt.run(
      snapshotId,
      k.keypointId,
      k.parentId,
      k.name,
      k.path,
      k.depth,
      k.answerCount,
      correctCount,
      k.questionCount,
      k.correctRatio,
      k.targetRatio,
      k.score,
    );
    depthHistogram[k.depth] = (depthHistogram[k.depth] ?? 0) + 1;
  }

  return { snapshotId, rows: flat.length, depthHistogram };
}

export interface RecordSnapshotResult extends InsertSnapshotResult {
  /** 是否复用当日已有同状态快照（仅更新 captured_at，未新增行） */
  deduplicated: boolean;
}

const SHANGHAI_DAY_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function shanghaiDay(ms: number): string {
  return SHANGHAI_DAY_FORMAT.format(new Date(ms));
}

function sameNullableNum(a: number | null | undefined, b: number | null | undefined): boolean {
  const va = a ?? null;
  const vb = b ?? null;
  if (va === vb) return true;
  if (va === null || vb === null) return false;
  return Math.abs(va - vb) < 1e-9;
}

function buildDepthHistogram(flat: readonly FlatKeypoint[]): Record<number, number> {
  const depthHistogram: Record<number, number> = {};
  for (const k of flat) {
    depthHistogram[k.depth] = (depthHistogram[k.depth] ?? 0) + 1;
  }
  return depthHistogram;
}

/**
 * 写入一次报告快照，并对「同日完全相同状态」去重（**调用方负责开事务**）。
 *
 * - 若最新一条快照与 capturedAt 处于同一 Asia/Shanghai 自然日，且核心聚合指标与
 *   所有节点的统计值完全一致，则只刷新该条快照的 captured_at（保持新鲜度指示），
 *   不再重复追加几百行 keypoint_stats。
 * - 若跨日或任意指标/节点有变化，则正常调用 insertSnapshot() 追加新快照。
 */
export function recordSnapshot(
  db: DatabaseSync,
  metrics: SnapshotMetrics,
  flat: readonly FlatKeypoint[],
  capturedAt: number = Date.now(),
): RecordSnapshotResult {
  const latest = db
    .prepare(
      `SELECT id, captured_at, quiz_id, quiz_name, forecast_score,
              answer_count, correct_count, exercise_count, exercise_day
         FROM report_snapshots
        ORDER BY captured_at DESC, id DESC
        LIMIT 1`,
    )
    .get() as
    | {
        id: number;
        captured_at: number;
        quiz_id: number | null;
        quiz_name: string | null;
        forecast_score: number | null;
        answer_count: number | null;
        correct_count: number | null;
        exercise_count: number | null;
        exercise_day: number | null;
      }
    | undefined;

  if (
    latest &&
    shanghaiDay(latest.captured_at) === shanghaiDay(capturedAt) &&
    latest.quiz_id === (metrics.quizId ?? null) &&
    latest.quiz_name === (metrics.quizName ?? null) &&
    sameNullableNum(latest.forecast_score, metrics.forecastScore) &&
    latest.answer_count === (metrics.answerCount ?? null) &&
    latest.correct_count === (metrics.correctCount ?? null) &&
    latest.exercise_count === (metrics.exerciseCount ?? null) &&
    latest.exercise_day === (metrics.exerciseDay ?? null)
  ) {
    const existingStats = db
      .prepare(
        `SELECT keypoint_id, answer_count, correct_count, correct_ratio, score
           FROM keypoint_stats
          WHERE snapshot_id = ?`,
      )
      .all(latest.id) as unknown as {
      keypoint_id: number;
      answer_count: number | null;
      correct_count: number | null;
      correct_ratio: number | null;
      score: number | null;
    }[];

    if (existingStats.length === flat.length) {
      const byId = new Map(existingStats.map((row) => [row.keypoint_id, row]));
      let allMatch = true;
      for (const k of flat) {
        const row = byId.get(k.keypointId);
        if (!row) {
          allMatch = false;
          break;
        }
        const expectedCorrect =
          k.answerCount !== null && k.correctRatio !== null
            ? Math.round((k.answerCount * k.correctRatio) / 100)
            : null;
        if (
          row.answer_count !== (k.answerCount ?? null) ||
          row.correct_count !== expectedCorrect ||
          !sameNullableNum(row.correct_ratio, k.correctRatio) ||
          !sameNullableNum(row.score, k.score)
        ) {
          allMatch = false;
          break;
        }
      }

      if (allMatch) {
        db.prepare("UPDATE report_snapshots SET captured_at = ? WHERE id = ?").run(
          capturedAt,
          latest.id,
        );
        return {
          snapshotId: latest.id,
          rows: 0,
          depthHistogram: buildDepthHistogram(flat),
          deduplicated: true,
        };
      }
    }
  }

  const inserted = insertSnapshot(db, metrics, flat, capturedAt);
  return { ...inserted, deduplicated: false };
}

// ---------------------------------------------------------------------------
// keypoint_catalog：当前大纲树（UPSERT + 清理）
// ---------------------------------------------------------------------------

const UPSERT_CATALOG_SQL = `
  INSERT INTO keypoint_catalog (
    keypoint_id, parent_id, name, path, depth, question_count
  ) VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT(keypoint_id) DO UPDATE SET
    parent_id      = excluded.parent_id,
    name           = excluded.name,
    path           = excluded.path,
    depth          = excluded.depth,
    question_count = excluded.question_count
`;

export interface UpsertCatalogResult {
  written: number;
  deleted: number;
}

/**
 * 更新「当前大纲树」（**调用方负责开事务**）。
 *
 * UPSERT + 清理已消失的节点：大纲调整后，被删掉的考点要从 catalog 移除，
 * 否则下游按 catalog 算分母会偏大。
 *
 * 注意：catalog 是**当前口径**，每次快照都会覆盖它；
 * 历史快照的层级信息存在 keypoint_stats 自己身上（含 path/name/depth），
 * 不依赖 catalog —— 这是 D13 之后定下的规则。
 */
export function upsertKeypointCatalog(
  db: DatabaseSync,
  flat: readonly FlatKeypoint[],
): UpsertCatalogResult {
  // 防御第二层（M36.1）：空输入永远到不了下面的 `DELETE ... NOT IN ()`。
  // SQLite 允许空 IN 列表，`NOT IN ()` 恒真 —— 那会把整张 catalog 清空，
  // 而本次快照会被当成「当前大纲」。调用方（syncReport）已有形状闸门，
  // 这里再拦一次，避免将来有人绕过 validator 直接调 repo。
  if (flat.length === 0) {
    throw new Error("upsertKeypointCatalog: flat 为空，拒绝执行（空快照不得清空 keypoint_catalog）");
  }

  const stmt = db.prepare(UPSERT_CATALOG_SQL);
  for (const k of flat) {
    stmt.run(
      k.keypointId,
      k.parentId,
      k.name,
      k.path,
      k.depth,
      k.questionCount,
    );
  }

  const placeholders = flat.map(() => "?").join(",");
  const del = db
    .prepare(
      `DELETE FROM keypoint_catalog
        WHERE keypoint_id NOT IN (${placeholders})`,
    )
    .run(...flat.map((k) => k.keypointId));

  return { written: flat.length, deleted: Number(del.changes) };
}

/** 最新快照（下游统一入口，避免各处重复写 ORDER BY） */
export interface SnapshotRow {
  id: number;
  captured_at: number;
  quiz_id: number | null;
  quiz_name: string | null;
  forecast_score: number | null;
  answer_count: number | null;
  correct_count: number | null;
  exercise_count: number | null;
  exercise_day: number | null;
  score_rank: number | null;
  total_users: number | null;
}

export function getLatestSnapshot(db: DatabaseSync): SnapshotRow | null {
  const row = db
    .prepare(
      `SELECT id, captured_at, quiz_id, quiz_name, forecast_score,
              answer_count, correct_count, exercise_count, exercise_day,
              score_rank, total_users
         FROM report_snapshots
        ORDER BY captured_at DESC, id DESC
        LIMIT 1`,
    )
    .get() as unknown as SnapshotRow | undefined;
  return row ?? null;
}
