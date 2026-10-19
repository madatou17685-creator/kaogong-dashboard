import test from "node:test";
import assert from "node:assert/strict";
import {
  aggregateDailyRollup,
  deriveDailyRollupTiming,
} from "./rollup.ts";

test("dailyRollup: timed_sessions=0 → minutes/secondsKnown 都是 null", () => {
  assert.deepEqual(
    deriveDailyRollupTiming({ seconds: 0, timedSessions: 0 }),
    { secondsKnown: null, minutes: null },
  );
  // 即使 seconds 有脏值，只要没有 timed session，也不能写 0 或脏值
  assert.deepEqual(
    deriveDailyRollupTiming({ seconds: 999, timedSessions: 0 }),
    { secondsKnown: null, minutes: null },
  );
});

test("dailyRollup: 有耗时 → 四舍五入到分钟", () => {
  assert.deepEqual(
    deriveDailyRollupTiming({ seconds: 125, timedSessions: 1 }),
    { secondsKnown: 125, minutes: 2 },
  );
  assert.deepEqual(
    deriveDailyRollupTiming({ seconds: 150, timedSessions: 1 }),
    { secondsKnown: 150, minutes: 3 },
  );
});

test("dailyRollup: 空数组 → 空结果", () => {
  assert.deepEqual(aggregateDailyRollup([]), []);
});

test("dailyRollup: 批量派生保持 NULL 语义", () => {
  const rows = aggregateDailyRollup([
    {
      date: "2026-10-19",
      sessions: 2,
      completed: 1,
      answered: 10,
      correct: 7,
      seconds: 125,
      timedSessions: 1,
    },
    {
      date: "2026-10-20",
      sessions: 1,
      completed: 0,
      answered: 0,
      correct: 0,
      seconds: 0,
      timedSessions: 0,
    },
  ]);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0]?.minutes, 2);
  assert.deepEqual(rows[0]?.secondsKnown, 125);
  assert.equal(rows[1]?.minutes, null);
  assert.equal(rows[1]?.secondsKnown, null);
});
