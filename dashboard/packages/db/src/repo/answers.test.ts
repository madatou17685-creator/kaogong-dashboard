/**
 * repo/answers.ts 写路径集成测试（M37.2）
 *
 * 用 openTestDb()（:memory: + 真实 migrations），不碰生产库。
 * 覆盖：成功后 attempts 归零、absent 24h 冷却、not_applicable 永久排除、
 * updated_time 并列时的 tie-breaker。
 */
import test from "node:test";
import assert from "node:assert/strict";
import { openTestDb } from "../testing.ts";
import {
  DETAIL_ABSENT_RETRY_MS,
  listPendingDetails,
  markDetailFetched,
} from "./answers.ts";

const NOW = 1_900_000_000_000;

function seedSession(
  db: ReturnType<typeof openTestDb>,
  opts: { id: number; updatedTime?: number },
): void {
  db.prepare(
    `INSERT INTO sessions (exercise_id, name, sheet_type, status, updated_time)
     VALUES (?, ?, 3, 1, ?)`,
  ).run(opts.id, `s${opts.id}`, opts.updatedTime ?? NOW - 86_400_000);
}

test("markDetailFetched: 成功后 detail_attempts 归零、error 清空", () => {
  const db = openTestDb();
  try {
    seedSession(db, { id: 1 });
    db.prepare(
      `UPDATE sessions
          SET detail_status = 'error', detail_attempts = 3,
              detail_last_tried_at = ?, detail_last_error = 'boom'
        WHERE exercise_id = 1`,
    ).run(NOW - 60_000);

    markDetailFetched(db, 1, NOW);

    const row = db
      .prepare(
        `SELECT detail_status, detail_attempts, detail_fetched_at, detail_last_error
           FROM sessions WHERE exercise_id = 1`,
      )
      .get() as unknown as {
      detail_status: string;
      detail_attempts: number;
      detail_fetched_at: number;
      detail_last_error: string | null;
    };
    assert.equal(row.detail_status, "ok");
    assert.equal(row.detail_attempts, 0);
    assert.equal(row.detail_fetched_at, NOW);
    assert.equal(row.detail_last_error, null);
  } finally {
    db.close();
  }
});

test("listPendingDetails: absent 冷却 24h（1h/23h 排除，25h 放行）", () => {
  const db = openTestDb();
  try {
    const seedAbsent = (id: number, lastTriedAt: number): void => {
      seedSession(db, { id });
      db.prepare(
        `UPDATE sessions
            SET detail_status = 'absent', detail_attempts = 0,
                detail_last_tried_at = ?
          WHERE exercise_id = ?`,
      ).run(lastTriedAt, id);
    };
    seedAbsent(1, NOW - 3_600_000); // 1h
    seedAbsent(2, NOW - (DETAIL_ABSENT_RETRY_MS - 3_600_000)); // 23h
    seedAbsent(3, NOW - (DETAIL_ABSENT_RETRY_MS + 3_600_000)); // 25h

    const ids = listPendingDetails(db, { now: NOW }).map((r) => r.exercise_id);
    assert.deepEqual(ids, [3]);
  } finally {
    db.close();
  }
});

test("listPendingDetails: not_applicable 永久排除（再久也不放行）", () => {
  const db = openTestDb();
  try {
    seedSession(db, { id: 1 });
    db.prepare(
      `UPDATE sessions
          SET detail_status = 'not_applicable',
              detail_last_tried_at = ?
        WHERE exercise_id = 1`,
    ).run(NOW - 100 * 86_400_000);

    // 全量与增量都不应选中
    assert.deepEqual(
      listPendingDetails(db, { now: NOW }).map((r) => r.exercise_id),
      [],
    );
    assert.deepEqual(
      listPendingDetails(db, { incremental: true, now: NOW }).map(
        (r) => r.exercise_id,
      ),
      [],
    );
  } finally {
    db.close();
  }
});

test("listPendingDetails(incremental): absent 冷却与骨架/1h retry 绑定顺序正确", () => {
  const db = openTestDb();
  try {
    const seedIncrementalAbsent = (id: number, lastTriedAt: number): void => {
      seedSession(db, { id, updatedTime: NOW - 86_400_000 });
      db.prepare(
        `UPDATE sessions
            SET report_fetched_at = ?, detail_status = 'absent',
                detail_attempts = 0, detail_last_tried_at = ?
          WHERE exercise_id = ?`,
      ).run(NOW - 10 * 86_400_000, lastTriedAt, id);
    };
    seedIncrementalAbsent(1, NOW - 3_600_000); // 1h：排除
    seedIncrementalAbsent(2, NOW - (DETAIL_ABSENT_RETRY_MS + 3_600_000)); // 25h：放行

    const ids = listPendingDetails(db, { incremental: true, now: NOW }).map(
      (r) => r.exercise_id,
    );
    assert.deepEqual(ids, [2]);
  } finally {
    db.close();
  }
});

test("listPendingDetails: updated_time 相同时按 exercise_id DESC", () => {
  const db = openTestDb();
  try {
    seedSession(db, { id: 10, updatedTime: NOW });
    seedSession(db, { id: 20, updatedTime: NOW });

    const ids = listPendingDetails(db, { now: NOW }).map((r) => r.exercise_id);
    assert.deepEqual(ids, [20, 10]);
  } finally {
    db.close();
  }
});
