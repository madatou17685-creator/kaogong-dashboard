/**
 * repo/sessions.ts 写路径集成测试（M37.2）
 *
 * 用 openTestDb()（:memory: + 真实 migrations），不碰生产库。
 * 覆盖：成功后 attempts 归零、absent 24h 冷却、updated_time 并列时的 tie-breaker。
 */
import test from "node:test";
import assert from "node:assert/strict";
import { openTestDb } from "../testing.ts";
import {
  REPORT_ABSENT_RETRY_MS,
  applyReport,
  listPendingReports,
  upsertHistoryRows,
} from "./sessions.ts";

/** 固定基准时间；所有相对时间都从它算，测试可复现 */
const NOW = 1_900_000_000_000;

function seedSession(
  db: ReturnType<typeof openTestDb>,
  opts: { id: number; updatedTime?: number; sheetType?: number; status?: number },
): void {
  db.prepare(
    `INSERT INTO sessions (exercise_id, name, sheet_type, status, updated_time)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(
    opts.id,
    `s${opts.id}`,
    opts.sheetType ?? 3,
    opts.status ?? 1,
    opts.updatedTime ?? NOW - 86_400_000,
  );
}

test("applyReport: 成功后 report_attempts 归零、error 清空", () => {
  const db = openTestDb();
  try {
    seedSession(db, { id: 1 });
    db.prepare(
      `UPDATE sessions
          SET report_status = 'error', report_attempts = 3,
              report_last_tried_at = ?, report_last_error = 'boom'
        WHERE exercise_id = 1`,
    ).run(NOW - 60_000);

    const result = applyReport(
      db,
      {
        exerciseId: 1,
        questionCount: 1,
        answers: [{ questionId: 101, correct: true }],
        chapters: [],
        keypoints: [],
      },
      NOW,
    );

    const row = db
      .prepare(
        `SELECT report_status, report_attempts, report_fetched_at, report_last_error
           FROM sessions WHERE exercise_id = 1`,
      )
      .get() as unknown as {
      report_status: string;
      report_attempts: number;
      report_fetched_at: number;
      report_last_error: string | null;
    };
    assert.equal(result.answerRows, 1);
    assert.equal(row.report_status, "ok");
    assert.equal(row.report_attempts, 0);
    assert.equal(row.report_fetched_at, NOW);
    assert.equal(row.report_last_error, null);
  } finally {
    db.close();
  }
});

test("listPendingReports: absent 冷却 24h（1h/2h 排除，25h 放行）", () => {
  const db = openTestDb();
  try {
    const seedAbsent = (id: number, lastTriedAt: number): void => {
      seedSession(db, { id });
      db.prepare(
        `UPDATE sessions
            SET report_status = 'absent', report_attempts = 0,
                report_last_tried_at = ?
          WHERE exercise_id = ?`,
      ).run(lastTriedAt, id);
    };
    seedAbsent(1, NOW - 3_600_000); // 1h：1h retry 与 24h 冷却都不过
    seedAbsent(2, NOW - (REPORT_ABSENT_RETRY_MS - 3_600_000)); // 23h：过了 1h，未过 24h
    seedAbsent(3, NOW - (REPORT_ABSENT_RETRY_MS + 3_600_000)); // 25h：放行

    const ids = listPendingReports(db, { now: NOW }).map((r) => r.exercise_id);
    assert.deepEqual(ids, [3]);
  } finally {
    db.close();
  }
});

test("listPendingReports(incremental): absent 冷却与 1h retry 绑定顺序正确", () => {
  const db = openTestDb();
  try {
    const seedIncrementalAbsent = (id: number, lastTriedAt: number): void => {
      seedSession(db, { id, updatedTime: NOW - 86_400_000 });
      db.prepare(
        `UPDATE sessions
            SET report_fetched_at = ?, report_status = 'absent',
                report_attempts = 0, report_last_tried_at = ?
          WHERE exercise_id = ?`,
      ).run(NOW - 10 * 86_400_000, lastTriedAt, id);
    };
    seedIncrementalAbsent(1, NOW - 3_600_000); // 1h：排除
    seedIncrementalAbsent(2, NOW - (REPORT_ABSENT_RETRY_MS + 3_600_000)); // 25h：放行

    const ids = listPendingReports(db, { incremental: true, now: NOW }).map(
      (r) => r.exercise_id,
    );
    assert.deepEqual(ids, [2]);
  } finally {
    db.close();
  }
});

test("listPendingReports: updated_time 相同时按 exercise_id DESC", () => {
  const db = openTestDb();
  try {
    seedSession(db, { id: 10, updatedTime: NOW });
    seedSession(db, { id: 20, updatedTime: NOW });

    const ids = listPendingReports(db, { now: NOW }).map((r) => r.exercise_id);
    assert.deepEqual(ids, [20, 10]);
  } finally {
    db.close();
  }
});

test("upsertHistoryRows: 同页重复 exerciseId 去重；0→1 清失败标记", () => {
  const db = openTestDb();
  try {
    const base = {
      exerciseId: 1,
      exerciseKey: "key-1",
      sheetName: "第一场",
      sheetType: 3,
      status: 0,
      updatedTime: NOW - 86_400_000,
      questionCount: 10,
    };

    const first = upsertHistoryRows(db, [
      base,
      { ...base, sheetName: "重复行（应丢弃）" },
    ]);
    assert.deepEqual(first, {
      received: 2,
      inserted: 1,
      updated: 0,
      deduped: 1,
    });
    const kept = db
      .prepare("SELECT name, status FROM sessions WHERE exercise_id = 1")
      .get() as { name: string; status: number };
    assert.equal(kept.name, "第一场");
    assert.equal(kept.status, 0);

    // 模拟上一轮采集留下的失败标记
    db.prepare(
      `UPDATE sessions
          SET report_status = 'absent', report_attempts = 3,
              report_last_tried_at = ?, detail_status = 'error',
              detail_attempts = 2, detail_last_tried_at = ?
        WHERE exercise_id = 1`,
    ).run(NOW - 60_000, NOW - 60_000);

    const second = upsertHistoryRows(db, [
      { ...base, sheetName: "第一场（已完成）", status: 1 },
    ]);
    assert.deepEqual(second, {
      received: 1,
      inserted: 0,
      updated: 1,
      deduped: 0,
    });

    const healed = db
      .prepare(
        `SELECT status, report_status, report_attempts, report_last_tried_at,
                detail_status, detail_attempts, detail_last_tried_at
           FROM sessions WHERE exercise_id = 1`,
      )
      .get() as unknown as {
      status: number;
      report_status: string | null;
      report_attempts: number;
      report_last_tried_at: number | null;
      detail_status: string | null;
      detail_attempts: number;
      detail_last_tried_at: number | null;
    };
    assert.deepEqual({ ...healed }, {
      status: 1,
      report_status: null,
      report_attempts: 0,
      report_last_tried_at: null,
      detail_status: null,
      detail_attempts: 0,
      detail_last_tried_at: null,
    });
  } finally {
    db.close();
  }
});

test("upsertHistoryRows: 字段未变化时不计入 updated（避免误触发快照/错题重拉）", () => {
  const db = openTestDb();
  try {
    const item = {
      exerciseId: 42,
      exerciseKey: "key-42",
      sheetName: "行测模考",
      sheetType: 3,
      difficulty: 3.5,
      status: 1,
      updatedTime: NOW - 86_400_000,
      questionCount: 20,
    };

    assert.deepEqual(upsertHistoryRows(db, [item]), {
      received: 1,
      inserted: 1,
      updated: 0,
      deduped: 0,
    });

    // 原样重入 → updated 必须为 0
    assert.deepEqual(upsertHistoryRows(db, [item]), {
      received: 1,
      inserted: 0,
      updated: 0,
      deduped: 0,
    });

    // 已拉过 report 时，仅 history 里的 difficulty / questionCount 不同也不计入 updated
    db.prepare("UPDATE sessions SET report_fetched_at = ? WHERE exercise_id = 42").run(
      NOW,
    );
    assert.deepEqual(
      upsertHistoryRows(db, [{ ...item, difficulty: 4.0, questionCount: 0 }]),
      {
        received: 1,
        inserted: 0,
        updated: 0,
        deduped: 0,
      },
    );

    // updatedTime 真实前进 → updated 计为 1
    assert.deepEqual(
      upsertHistoryRows(db, [{ ...item, updatedTime: NOW }]),
      {
        received: 1,
        inserted: 0,
        updated: 1,
        deduped: 0,
      },
    );
  } finally {
    db.close();
  }
});
