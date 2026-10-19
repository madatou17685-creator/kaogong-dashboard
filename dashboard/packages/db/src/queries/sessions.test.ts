import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  isValidExam,
  listSessions,
  parseSessionListParams,
  populationStdDev,
} from "./sessions.ts";

test("validExam: 0.89 → partial", () => {
  assert.equal(isValidExam(89, 100), false);
});

test("validExam: 0.9 → valid（边界含）", () => {
  assert.equal(isValidExam(90, 100), true);
});

test("validExam: 0.91 → valid", () => {
  assert.equal(isValidExam(91, 100), true);
});

test("validExam: question_count=0 → false，不产生 NaN/Infinity", () => {
  assert.equal(isValidExam(0, 0), false);
  assert.equal(isValidExam(10, 0), false);
});

test("populationStdDev: 锁定总体公式（÷n）", () => {
  const values = [64, 57, 66, 61, 61, 60.41, 66.9, 63, 68.1, 61.7, 68, 65.3, 61.3, 73.3, 66.2];
  assert.ok(Math.abs(populationStdDev(values) - 3.92446310553) < 1e-9);
  assert.ok(Math.abs(populationStdDev(values) - 4.06220524205) > 0.05);
});

test("listSessions: score desc 按归一化分数排序，10/10 在 73.3/100 前", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE sessions (
      exercise_id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      sheet_type INTEGER,
      status INTEGER,
      updated_time INTEGER,
      question_count INTEGER NOT NULL DEFAULT 0,
      answer_count INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      score REAL NOT NULL DEFAULT 0,
      full_mark REAL NOT NULL DEFAULT 0,
      paper_rank_pct REAL
    )
  `);
  const insert = db.prepare(
    `INSERT INTO sessions (
       exercise_id, name, sheet_type, status, updated_time,
       question_count, answer_count, correct_count, score, full_mark, paper_rank_pct
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
  );
  insert.run(1, "真题 73.3/100", 1, 1, 1000, 110, 110, 81, 73.3, 100);
  insert.run(2, "练习 10/10", 3, 1, 2000, 10, 10, 10, 0, 0);
  insert.run(3, "未完成 90/100", 1, 0, 3000, 0, 0, 0, 90, 100);

  const params = parseSessionListParams({ sort: "score", dir: "desc" });
  const result = listSessions(db, params, Date.parse("2026-10-20T00:00:00+08:00"));
  assert.deepEqual(
    result.rows.map((row) => row.exerciseId),
    [2, 1, 3],
  );
  db.close();
});
