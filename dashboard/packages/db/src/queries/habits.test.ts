import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  computeGaps,
  computeStreaks,
  fillHourDistribution,
  fillWeekdayDistribution,
  getTimeOfDay,
  getWeekday,
} from "./habits.ts";

test("streakGap: 空数组 → 0/0，断档 []", () => {
  assert.deepEqual(computeStreaks([], "2026-10-19"), {
    longest: 0,
    current: 0,
  });
  assert.deepEqual(computeGaps([]), []);
});

test("streakGap: 单日 → 连续 1，断档 []", () => {
  assert.deepEqual(computeStreaks(["2026-10-19"], "2026-10-19"), {
    longest: 1,
    current: 1,
  });
  assert.deepEqual(computeGaps(["2026-10-19"]), []);
});

test("streakGap: 连续 6 天 → 6", () => {
  const dates = [
    "2026-03-06",
    "2026-03-07",
    "2026-03-08",
    "2026-03-09",
    "2026-03-10",
    "2026-03-11",
  ];
  assert.deepEqual(computeStreaks(dates, "2026-03-11"), {
    longest: 6,
    current: 6,
  });
});

test("streakGap: 断档 326 天 fixture", () => {
  const gaps = computeGaps(["2023-02-09", "2024-01-01"]);
  assert.deepEqual(gaps, [
    { from: "2023-02-09", to: "2024-01-01", days: 326 },
  ]);
});

test("streakGap: 断档 400 天 fixture", () => {
  const gaps = computeGaps(["2024-10-15", "2025-11-19"]);
  assert.deepEqual(gaps, [
    { from: "2024-10-15", to: "2025-11-19", days: 400 },
  ]);
});

test("streakGap: 当前连续只从 asOf 或前一天向前算", () => {
  assert.deepEqual(computeStreaks(["2026-10-17"], "2026-10-19"), {
    longest: 1,
    current: 0,
  });
  assert.deepEqual(computeStreaks(["2026-10-18"], "2026-10-19"), {
    longest: 1,
    current: 1,
  });
});

test("fillHourDistribution: 稀疏聚合补 24 小时、重复累加、忽略越界", () => {
  const rows = [
    { hour: 17, sessions: 2 },
    { hour: 0, sessions: 1 },
    { hour: 17, sessions: 3 },
    { hour: 24, sessions: 9 },
    { hour: -1, sessions: 9 },
  ];
  const filled = fillHourDistribution(rows);
  assert.equal(filled.length, 24);
  assert.deepEqual(filled[0], { hour: 0, sessions: 1 });
  assert.deepEqual(filled[17], { hour: 17, sessions: 5 });
  assert.equal(filled.reduce((sum, row) => sum + row.sessions, 0), 6);
  assert.deepEqual(
    filled.map((row) => row.hour),
    Array.from({ length: 24 }, (_, hour) => hour),
  );
});

test("fillWeekdayDistribution: 0=周日，补 7 天、重复累加", () => {
  const filled = fillWeekdayDistribution([
    { dow: 6, sessions: 2 },
    { dow: 0, sessions: 3 },
    { dow: 6, sessions: 1 },
  ]);
  assert.deepEqual(
    filled.map((row) => row.sessions),
    [3, 0, 0, 0, 0, 0, 3],
  );
  assert.deepEqual(filled[0], { dow: 0, sessions: 3 });
  assert.deepEqual(filled[6], { dow: 6, sessions: 3 });
});

test("getTimeOfDay/getWeekday: updated_time 按 Asia/Shanghai 归小时/星期", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(
    `CREATE TABLE sessions (
       exercise_id INTEGER PRIMARY KEY,
       updated_time INTEGER
     )`,
  );
  const insert = db.prepare(
    "INSERT INTO sessions (exercise_id, updated_time) VALUES (?, ?)",
  );
  // 2026-10-19 是周一；2026-10-18 是周日。
  insert.run(1, Date.parse("2026-10-19T17:30:00+08:00"));
  insert.run(2, Date.parse("2026-10-19T19:00:00+08:00"));
  insert.run(3, Date.parse("2026-10-18T00:30:00+08:00"));

  const hours = getTimeOfDay(db);
  assert.equal(hours.length, 24);
  assert.equal(hours[0]?.sessions, 1);
  assert.equal(hours[17]?.sessions, 1);
  assert.equal(hours[19]?.sessions, 1);

  const weekdays = getWeekday(db);
  assert.equal(weekdays.length, 7);
  assert.equal(weekdays[0]?.sessions, 1);
  assert.equal(weekdays[1]?.sessions, 2);
  db.close();
});
