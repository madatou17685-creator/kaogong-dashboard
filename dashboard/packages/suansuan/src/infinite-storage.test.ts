import test from "node:test";
import assert from "node:assert/strict";
import { generateInfiniteDrillSet } from "./infinite-drill.ts";
import {
  buildInfiniteStats,
  combineSuansuanHomeStats,
  emptyInfiniteStorage,
  mergeInfiniteStorage,
  parseInfiniteStorage,
  recordInfiniteAttempt,
  recordInfiniteSession,
} from "./infinite-storage.ts";
import { buildSuansuanBankIndex } from "./bank-index.ts";
import { buildSuansuanStats } from "./stats.ts";
import { emptySuansuanStorage, recordSuansuanAttempt } from "./storage.ts";
import { SUANSUAN_FIXTURE_BANK } from "./test-fixtures.ts";

test("infinite-storage: 答错入错题快照、答对自动移出、解析往返", () => {
  const [q] = generateInfiniteDrillSet("div_to_mul", 1, 101);
  assert.ok(q);
  const now = new Date(2026, 11, 28, 12, 0, 0).getTime();

  let state = emptyInfiniteStorage();
  state = recordInfiniteAttempt(state, {
    question: q,
    at: now,
    correct: false,
    elapsedMs: 4200,
    practiceMode: "practice",
    sessionId: "s1",
    userText: "A=1000，X=-50",
  });
  assert.equal(Object.keys(state.wrong).length, 1);

  const roundTrip = parseInfiniteStorage(JSON.stringify(state));
  assert.equal(roundTrip.attempts.length, 1);
  assert.equal(Object.keys(roundTrip.wrong).length, 1);

  const afterCorrect = recordInfiniteAttempt(roundTrip, {
    question: q,
    at: now + 5000,
    correct: true,
    elapsedMs: 3100,
    practiceMode: "practice",
    sessionId: "s2",
    userText: "A=1053，X=-53",
  });
  assert.equal(Object.keys(afterCorrect.wrong).length, 0);
  assert.equal(afterCorrect.attempts.length, 2);
});

test("infinite-storage: 双端合并按 id 去重且保留较新错题", () => {
  const [q] = generateInfiniteDrillSet("avg_growth", 1, 202);
  assert.ok(q);
  const now = Date.now();
  const local = recordInfiniteAttempt(emptyInfiniteStorage(), {
    id: "a1",
    question: q,
    at: now,
    correct: false,
    elapsedMs: 3000,
    practiceMode: "practice",
    sessionId: "s1",
    userText: "10",
  });
  const server = recordInfiniteSession(
    recordInfiniteAttempt(emptyInfiniteStorage(), {
      id: "a1",
      question: q,
      at: now,
      correct: false,
      elapsedMs: 3000,
      practiceMode: "practice",
      sessionId: "s1",
      userText: "10",
    }),
    {
      id: "sess-1",
      at: now,
      mode: "practice",
      kind: "avg_growth",
      practiceMode: "practice",
      itemCount: 10,
      answeredCount: 10,
      correctCount: 8,
      skippedCount: 0,
      activeMs: 45000,
    },
  );
  const merged = mergeInfiniteStorage(local, server);
  assert.equal(merged.attempts.length, 1);
  assert.equal(merged.sessions.length, 1);
  assert.equal(Object.keys(merged.wrong).length, 1);
});

test("infinite-storage: combineSuansuanHomeStats 空无限练与纯静库一致，有记录时正确合并", () => {
  const index = buildSuansuanBankIndex(SUANSUAN_FIXTURE_BANK);
  const now = new Date(2026, 11, 28, 12, 0, 0).getTime();

  const staticStorage = recordSuansuanAttempt(emptySuansuanStorage(), {
    questionId: "ss-61-01-sum-01",
    at: now,
    answer: { kind: "number", value: 1 },
    correct: true,
    elapsedMs: 4000,
    practiceMode: "practice",
    sessionId: "bs1",
  });
  const staticStats = buildSuansuanStats(staticStorage, index, now);
  const emptyInfStats = buildInfiniteStats(emptyInfiniteStorage(), now);

  const baseline = combineSuansuanHomeStats(
    staticStats,
    emptyInfStats,
    staticStorage.sessions,
    [],
    now,
  );
  assert.equal(baseline.todayCount, staticStats.todayCount);
  assert.equal(baseline.totalAttempts, staticStats.totalAttempts);
  assert.equal(baseline.accuracy, staticStats.accuracy);
  assert.equal(baseline.wrongCount, staticStats.wrongCount);
  assert.equal(baseline.streakDays, staticStats.streakDays);

  const [q] = generateInfiniteDrillSet("div_to_mul", 1, 303);
  assert.ok(q);
  let infStorage = recordInfiniteAttempt(emptyInfiniteStorage(), {
    question: q,
    at: now,
    correct: false,
    elapsedMs: 5000,
    practiceMode: "timed",
    sessionId: "is1",
    userText: "A=1000，X=-50",
  });
  infStorage = recordInfiniteSession(infStorage, {
    id: "is1",
    at: now + 1000,
    mode: "practice",
    kind: "div_to_mul",
    practiceMode: "timed",
    itemCount: 10,
    answeredCount: 10,
    correctCount: 7,
    skippedCount: 0,
    activeMs: 60000,
  });
  const infStats = buildInfiniteStats(infStorage, now);
  const combined = combineSuansuanHomeStats(
    staticStats,
    infStats,
    staticStorage.sessions,
    infStorage.sessions,
    now,
  );
  assert.equal(combined.todayCount, 2);
  assert.equal(combined.totalAttempts, 2);
  assert.equal(combined.accuracy, 0.5);
  assert.equal(combined.wrongCount, 1);
  assert.equal(combined.recentSessions[0]?.source, "infinite");
  assert.match(combined.recentSessions[0]?.modeLabel ?? "", /化除为乘/);
});
