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
