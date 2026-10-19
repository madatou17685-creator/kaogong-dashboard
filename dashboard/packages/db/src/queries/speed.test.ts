import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  getSlowAnswerCount,
  getSlowestAnswers,
  median,
  p90,
  percentile,
} from "./speed.ts";

const close = (actual: number | null, expected: number, eps = 1e-9): void => {
  assert.ok(actual !== null, "actual is null");
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${actual} != ${expected} (±${eps})`,
  );
};

test("percentile: 1..100 → P90=90.1 / P50=50.5（线性插值）", () => {
  const values = Array.from({ length: 100 }, (_, i) => i + 1);
  close(p90(values), 90.1);
  close(median(values), 50.5);
});

test("percentile: n=1 返回该值", () => {
  close(percentile([42], 0.5), 42);
  close(percentile([42], 0.9), 42);
});

test("percentile: 线性插值公式（[0,10] P25=2.5）", () => {
  close(percentile([0, 10], 0.25), 2.5);
});

test("percentile: 空数组返回 null", () => {
  assert.equal(percentile([], 0.5), null);
  assert.equal(median([]), null);
  assert.equal(p90([]), null);
});

test("getSlowestAnswers: time_sec>0 降序、limit 边界、排除真题", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE sessions (
      exercise_id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      sheet_type INTEGER,
      status INTEGER,
      updated_time INTEGER
    );
    CREATE TABLE answers (
      session_id INTEGER NOT NULL,
      question_id INTEGER NOT NULL,
      correct INTEGER,
      time_sec INTEGER
    )
  `);
  db.prepare(
    "INSERT INTO sessions (exercise_id, name, sheet_type, status, updated_time) VALUES (?, ?, ?, ?, ?)",
  ).run(1, "AI 刷题班", 3, 1, 1000);
  db.prepare(
    "INSERT INTO sessions (exercise_id, name, sheet_type, status, updated_time) VALUES (?, ?, ?, ?, ?)",
  ).run(2, "真题", 1, 1, 2000);
  const answer = db.prepare(
    "INSERT INTO answers (session_id, question_id, correct, time_sec) VALUES (?, ?, ?, ?)",
  );
  answer.run(1, 10, 1, 300);
  answer.run(1, 11, 0, 100);
  answer.run(1, 12, 1, 200);
  answer.run(1, 13, 1, 500);
  answer.run(2, 20, 1, 0);

  const top2 = getSlowestAnswers(db, 2);
  assert.deepEqual(
    top2.map((row) => row.timeSec),
    [500, 300],
  );
  assert.deepEqual(
    { ...top2[0] },
    {
      questionId: 13,
      timeSec: 500,
      correct: 1,
      sessionId: 1,
      sessionName: "AI 刷题班",
      sheetType: 3,
    },
  );
  assert.equal(getSlowestAnswers(db, 0).length, 0);
  assert.equal(getSlowestAnswers(db, 100).length, 4);
  assert.equal(getSlowAnswerCount(db, "all"), 3);
  db.close();
});
