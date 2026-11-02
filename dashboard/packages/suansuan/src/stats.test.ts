import assert from "node:assert/strict";
import test from "node:test";
import { buildSuansuanBankIndex } from "./bank-index.ts";
import { buildSuansuanStats, localDateKey } from "./stats.ts";
import {
  emptySuansuanStorage,
  recordSuansuanAttempt,
  setSuansuanLastConfig,
} from "./storage.ts";
import { SUANSUAN_FIXTURE_BANK } from "./test-fixtures.ts";
import type { SuansuanConfig, SuansuanStorageV1 } from "./types.ts";

const index = buildSuansuanBankIndex(SUANSUAN_FIXTURE_BANK);
const NOW = new Date(2026, 10, 2, 12, 0, 0).getTime();

function atDaysAgo(days: number): number {
  const date = new Date(NOW);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() - days,
    12,
    0,
    0,
  ).getTime();
}

function add(
  storage: SuansuanStorageV1,
  questionId: string,
  at: number,
  correct: boolean,
  elapsedMs = 1000,
): SuansuanStorageV1 {
  return recordSuansuanAttempt(storage, {
    questionId,
    at,
    answer: { kind: "number", value: 1 },
    correct,
    elapsedMs,
    practiceMode: "practice",
    sessionId: "s-test",
  });
}

const assignmentConfig: SuansuanConfig = {
  mode: "assignment",
  practiceMode: "practice",
  cohort: 61,
  assignment: 1,
  type: null,
  count: 47,
  seed: "default",
  ids: [],
};

test("今日 / 正确率 / 中位有效用时 / 连续天数 / 14 天 / 分题型", () => {
  let storage = emptySuansuanStorage();
  storage = add(storage, "ss-61-01-sum-01", atDaysAgo(0), true, 5000);
  storage = add(storage, "ss-61-01-sum-02", atDaysAgo(0), true, 0);
  storage = add(storage, "ss-62-13-sum-01", atDaysAgo(0), false, 10000);
  storage = add(storage, "ss-61-01-divide-01", atDaysAgo(1), true, 3000);
  storage = add(storage, "ss-61-01-divide-02", atDaysAgo(3), false, 0);

  const stats = buildSuansuanStats(storage, index, NOW);
  assert.equal(stats.todayCount, 3);
  assert.equal(stats.totalAttempts, 5);
  assert.equal(stats.correctCount, 3);
  assert.equal(stats.accuracy, 0.6);
  assert.equal(stats.medianElapsedMs, 5000);
  assert.equal(stats.streakDays, 2);
  assert.equal(stats.wrongCount, 2);
  assert.equal(stats.unknownWrongCount, 0);

  assert.equal(stats.last14Days.length, 14);
  assert.equal(stats.last14Days.at(-1)?.date, localDateKey(NOW));
  assert.equal(stats.last14Days.at(-1)?.count, 3);
  assert.equal(
    stats.last14Days.reduce((total, bucket) => total + bucket.count, 0),
    5,
  );

  assert.equal(stats.byType.sum.attempts, 3);
  assert.equal(stats.byType.sum.correct, 2);
  assert.equal(stats.byType.sum.accuracy, 2 / 3);
  assert.equal(stats.byType.sum.medianElapsedMs, 7500);
  assert.equal(stats.byType.sum.wrongCount, 1);
  assert.equal(stats.byType.divide.attempts, 2);
  assert.equal(stats.byType.divide.medianElapsedMs, 3000);
  assert.equal(stats.byType.divide.wrongCount, 1);
  assert.equal(stats.byType.assume.attempts, 0);
  assert.equal(stats.byType.assume.accuracy, null);
});

test("中位用时只取 elapsedMs>0；全 0 时为 null", () => {
  let storage = emptySuansuanStorage();
  storage = add(storage, "ss-61-01-sum-01", atDaysAgo(0), true, 0);
  storage = add(storage, "ss-61-01-sum-02", atDaysAgo(0), true, 0);
  const stats = buildSuansuanStats(storage, index, NOW);
  assert.equal(stats.medianElapsedMs, null);
  assert.equal(stats.byType.sum.medianElapsedMs, null);
});

test("14 天桶不含 14 天前的作答，但总作答仍计入", () => {
  let storage = emptySuansuanStorage();
  storage = add(storage, "ss-61-01-sum-01", atDaysAgo(0), true);
  storage = add(storage, "ss-61-01-sum-02", atDaysAgo(14), true);
  const stats = buildSuansuanStats(storage, index, NOW);
  assert.equal(stats.totalAttempts, 2);
  assert.equal(
    stats.last14Days.reduce((total, bucket) => total + bucket.count, 0),
    1,
  );
});

test("连续天数：今天/昨天回溯；断档停止", () => {
  let three = emptySuansuanStorage();
  three = add(three, "ss-61-01-sum-01", atDaysAgo(0), true);
  three = add(three, "ss-61-01-sum-02", atDaysAgo(1), true);
  three = add(three, "ss-61-01-divide-01", atDaysAgo(2), true);
  assert.equal(buildSuansuanStats(three, index, NOW).streakDays, 3);

  let gap = emptySuansuanStorage();
  gap = add(gap, "ss-61-01-sum-01", atDaysAgo(0), true);
  gap = add(gap, "ss-61-01-sum-02", atDaysAgo(2), true);
  assert.equal(buildSuansuanStats(gap, index, NOW).streakDays, 1);

  const empty = buildSuansuanStats(emptySuansuanStorage(), index, NOW);
  assert.equal(empty.streakDays, 0);
});

test("下一步：有可重练错题 → review（未知题说明，n/顺序）", () => {
  let storage = emptySuansuanStorage();
  storage = add(storage, "ss-61-01-sum-01", atDaysAgo(2), false);
  storage = add(storage, "ss-61-01-sum-02", atDaysAgo(1), false);
  storage = add(storage, "ss-62-14-sum-01", atDaysAgo(1), false);

  const stats = buildSuansuanStats(storage, index, NOW);
  assert.equal(stats.wrongCount, 2);
  assert.equal(stats.unknownWrongCount, 1);
  assert.equal(stats.nextAction.kind, "review");
  if (stats.nextAction.kind !== "review") return;
  assert.deepEqual(stats.nextAction.ids, [
    "ss-61-01-sum-02",
    "ss-61-01-sum-01",
  ]);
  assert.equal(stats.nextAction.unknownCount, 1);
  assert.match(stats.nextAction.reason, /待重练 2 题/);
  assert.match(stats.nextAction.reason, /1 题不在当前题库/);
  assert.ok(stats.nextAction.href.startsWith("/suansuan/drill?mode=review"));
});

test("下一步：无错题 + lastConfig 非 review → continue", () => {
  let storage = add(
    emptySuansuanStorage(),
    "ss-61-01-sum-01",
    atDaysAgo(0),
    true,
  );
  storage = setSuansuanLastConfig(storage, assignmentConfig);
  const stats = buildSuansuanStats(storage, index, NOW);
  assert.equal(stats.nextAction.kind, "continue");
  if (stats.nextAction.kind !== "continue") return;
  assert.equal(stats.nextAction.reason, "上次：61期作业一 · 整套");
  assert.ok(stats.nextAction.href.includes("mode=assignment"));
});

test("下一步：lastConfig.mode==='review' 不参与 continue，直接 start", () => {
  let storage = emptySuansuanStorage();
  storage = setSuansuanLastConfig(storage, {
    ...assignmentConfig,
    mode: "review",
    assignment: null,
    count: 1,
    ids: ["ss-61-01-sum-01"],
  });
  const stats = buildSuansuanStats(storage, index, NOW);
  assert.equal(stats.nextAction.kind, "start");
  if (stats.nextAction.kind !== "start") return;
  assert.match(stats.nextAction.reason, /n=0/);
});

test("下一步：start 三分支（n=0 / 样本不足 / 最低正确率）", () => {
  const empty = buildSuansuanStats(emptySuansuanStorage(), index, NOW);
  assert.equal(empty.nextAction.kind, "start");
  if (empty.nextAction.kind === "start") {
    assert.equal(empty.nextAction.type, "sum");
    assert.match(empty.nextAction.reason, /n=0/);
  }

  let small = emptySuansuanStorage();
  for (let offset = 0; offset < 4; offset += 1) {
    small = add(
      small,
      offset % 2 === 0 ? "ss-61-01-sum-01" : "ss-61-01-sum-02",
      atDaysAgo(0),
      true,
    );
  }
  const smallStats = buildSuansuanStats(small, index, NOW);
  assert.equal(smallStats.nextAction.kind, "start");
  if (smallStats.nextAction.kind === "start") {
    assert.equal(smallStats.nextAction.type, "sum");
    assert.match(smallStats.nextAction.reason, /样本不足（n<5）/);
  }

  // 先错后对：保留历史正确率，但错题已移出，下一步才走 start
  let mixed = emptySuansuanStorage();
  for (let offset = 0; offset < 3; offset += 1) {
    mixed = add(mixed, "ss-61-01-sum-01", atDaysAgo(0), false);
  }
  for (let offset = 0; offset < 3; offset += 1) {
    mixed = add(mixed, "ss-61-01-sum-01", atDaysAgo(0), true);
  }
  mixed = add(mixed, "ss-61-01-divide-01", atDaysAgo(0), false);
  for (let offset = 0; offset < 4; offset += 1) {
    mixed = add(mixed, "ss-61-01-divide-01", atDaysAgo(0), true);
  }
  const mixedStats = buildSuansuanStats(mixed, index, NOW);
  assert.equal(mixedStats.nextAction.kind, "start");
  if (mixedStats.nextAction.kind !== "start") return;
  assert.equal(mixedStats.nextAction.type, "sum");
  assert.match(mixedStats.nextAction.reason, /n=6/);
  assert.match(mixedStats.nextAction.reason, /正确率 50\.0%/);
});

test("review 优先级高于 continue 与 start", () => {
  let storage = add(
    emptySuansuanStorage(),
    "ss-61-01-sum-01",
    atDaysAgo(1),
    false,
  );
  storage = setSuansuanLastConfig(storage, assignmentConfig);
  const stats = buildSuansuanStats(storage, index, NOW);
  assert.equal(stats.nextAction.kind, "review");
});
