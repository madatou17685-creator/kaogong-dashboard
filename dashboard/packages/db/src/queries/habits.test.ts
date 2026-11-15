import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  abandonedCutoff,
  computeGaps,
  computeStreaks,
  fillHourDistribution,
  fillWeekdayDistribution,
  getHabits,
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

test("abandonedCutoff: asOf 上海日末往前 7 天，不是 UTC 零点", () => {
  const expected = Date.parse("2026-10-12T23:59:59.999+08:00");
  assert.equal(abandonedCutoff("2026-10-19"), expected);
  // 旧实现：toUtcMs(asOf) + DAY - 1 - 7*DAY = 上海 10-13 07:59:59.999，晚 8 小时
  assert.notEqual(
    abandonedCutoff("2026-10-19"),
    Date.parse("2026-10-19T00:00:00Z") + 86_400_000 - 1 - 7 * 86_400_000,
  );
});

test("弃卷边界：cutoff±1、上海凌晨盲区不多算、status=1 不计", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE sessions (
      exercise_id INTEGER PRIMARY KEY,
      status INTEGER,
      updated_time INTEGER
    );
    CREATE TABLE daily_rollup (
      date TEXT PRIMARY KEY,
      sessions INTEGER NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      answered INTEGER NOT NULL DEFAULT 0,
      correct INTEGER NOT NULL DEFAULT 0,
      minutes REAL NOT NULL DEFAULT 0,
      by_module TEXT,
      recomputed_at INTEGER NOT NULL DEFAULT 0,
      seconds_known INTEGER NOT NULL DEFAULT 0,
      timed_sessions INTEGER NOT NULL DEFAULT 0
    );
  `);
  const cutoff = abandonedCutoff("2026-10-19");
  const insert = db.prepare(
    "INSERT INTO sessions (exercise_id, status, updated_time) VALUES (?, ?, ?)",
  );
  insert.run(1, 0, cutoff + 1); // 仍在 7 天内 → 不弃卷
  insert.run(2, 0, cutoff - 1); // 超过 7 天 → 弃卷
  // 上海 10-13 04:00 落在 [新 cutoff, 旧 cutoff) 的 8 小时盲区：
  // 修复后不弃卷；旧实现会把它误算成弃卷（边界多算，不是漏算）。
  insert.run(3, 0, Date.parse("2026-10-13T04:00:00+08:00"));
  insert.run(4, 1, cutoff - 100 * 86_400_000); // 已完成，再老也不计入弃卷

  const c = getHabits(db, { asOf: "2026-10-19" }).completion;
  assert.equal(c.total, 4);
  assert.equal(c.completed, 1);
  assert.equal(c.uncompleted, 3);
  assert.equal(c.abandoned, 1);
  db.close();
});
