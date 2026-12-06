/**
 * repo/reports.ts 快照去重写入集成测试
 */
import test from "node:test";
import assert from "node:assert/strict";
import { openTestDb } from "../testing.ts";
import { recordSnapshot } from "./reports.ts";
import type { FlatKeypoint, SnapshotMetrics } from "./reports.ts";

// 2026-12-06 10:00:00+08:00
const DAY1_MORNING = Date.parse("2026-12-06T10:00:00+08:00");
// 2026-12-06 18:00:00+08:00
const DAY1_EVENING = Date.parse("2026-12-06T18:00:00+08:00");
// 2026-12-07 09:00:00+08:00
const DAY2_MORNING = Date.parse("2026-12-07T09:00:00+08:00");

const BASE_METRICS: SnapshotMetrics = {
  quizId: 1001,
  quizName: "行测",
  forecastScore: 69.93,
  answerCount: 3255,
  correctCount: 2325,
  exerciseCount: 200,
  exerciseDay: 45,
};

const BASE_FLAT: FlatKeypoint[] = [
  {
    keypointId: 1,
    parentId: null,
    name: "资料分析",
    path: "资料分析",
    depth: 0,
    ordinal: 0,
    answerCount: 500,
    questionCount: 1000,
    correctRatio: 82.4,
    targetRatio: 80,
    score: 16.5,
  },
];

function counts(db: ReturnType<typeof openTestDb>): { snaps: number; stats: number } {
  const snaps = Number(
    (db.prepare("SELECT COUNT(*) AS n FROM report_snapshots").get() as { n: number }).n,
  );
  const stats = Number(
    (db.prepare("SELECT COUNT(*) AS n FROM keypoint_stats").get() as { n: number }).n,
  );
  return { snaps, stats };
}

test("recordSnapshot: 同日同状态去重复用并刷新 captured_at，变化或跨日时新增", () => {
  const db = openTestDb();
  try {
    // 1. 首次写入：新增 1 条 snapshot + 1 行 keypoint_stats
    const r1 = recordSnapshot(db, BASE_METRICS, BASE_FLAT, DAY1_MORNING);
    assert.equal(r1.deduplicated, false);
    assert.equal(r1.rows, 1);
    assert.deepEqual(counts(db), { snaps: 1, stats: 1 });

    // 2. 同日完全相同数据：去重，只更新 captured_at
    const r2 = recordSnapshot(db, BASE_METRICS, BASE_FLAT, DAY1_EVENING);
    assert.equal(r2.deduplicated, true);
    assert.equal(r2.snapshotId, r1.snapshotId);
    assert.equal(r2.rows, 0);
    assert.deepEqual(counts(db), { snaps: 1, stats: 1 });

    const updated = db
      .prepare("SELECT captured_at FROM report_snapshots WHERE id = ?")
      .get(r1.snapshotId) as { captured_at: number };
    assert.equal(updated.captured_at, DAY1_EVENING);

    // 3. 同日指标变化：立即新增一条 snapshot
    const r3 = recordSnapshot(
      db,
      { ...BASE_METRICS, answerCount: 3260, correctCount: 2330 },
      BASE_FLAT,
      DAY1_EVENING + 60_000,
    );
    assert.equal(r3.deduplicated, false);
    assert.notEqual(r3.snapshotId, r1.snapshotId);
    assert.deepEqual(counts(db), { snaps: 2, stats: 2 });

    // 4. 跨日相同数据：每日至少保留 1 条新快照
    const r4 = recordSnapshot(
      db,
      { ...BASE_METRICS, answerCount: 3260, correctCount: 2330 },
      BASE_FLAT,
      DAY2_MORNING,
    );
    assert.equal(r4.deduplicated, false);
    assert.deepEqual(counts(db), { snaps: 3, stats: 3 });
  } finally {
    db.close();
  }
});
