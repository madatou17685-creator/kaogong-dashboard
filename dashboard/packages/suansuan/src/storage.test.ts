import assert from "node:assert/strict";
import test from "node:test";
import {
  SUANSUAN_ATTEMPT_LIMIT,
  SUANSUAN_SESSION_LIMIT,
  SUANSUAN_STORAGE_KEY,
  emptySuansuanStorage,
  mergeSuansuanStorage,
  parseSuansuanStorage,
  recordSuansuanAttempt,
  recordSuansuanSession,
  setSuansuanLastConfig,
  setSuansuanSettings,
  typeFromQuestionId,
} from "./storage.ts";
import type {
  SuansuanAttempt,
  SuansuanConfig,
  SuansuanSession,
  SuansuanSessionItemStats,
} from "./types.ts";

function zeroStats(): SuansuanSessionItemStats {
  return { count: 0, answered: 0, correct: 0, activeMs: 0 };
}

function makeSession(id: string, at: number): SuansuanSession {
  return {
    id,
    at,
    mode: "type",
    practiceMode: "practice",
    cohort: "mixed",
    assignment: null,
    type: "sum",
    itemCount: 2,
    answeredCount: 1,
    correctCount: 1,
    skippedCount: 0,
    activeMs: 1200,
    perType: {
      sum: { count: 2, answered: 1, correct: 1, activeMs: 1200 },
      subtract: zeroStats(),
      multiply: zeroStats(),
      divide: zeroStats(),
      compare: zeroStats(),
      assume: zeroStats(),
    },
    perSection: {
      basic: { count: 2, answered: 1, correct: 1, activeMs: 1200 },
      divide: zeroStats(),
      compare: zeroStats(),
      assume: zeroStats(),
    },
  };
}

function attemptInput(
  questionId: string,
  at: number,
  correct: boolean,
): Parameters<typeof recordSuansuanAttempt>[1] {
  return {
    questionId,
    at,
    answer: { kind: "number", value: 1 },
    correct,
    elapsedMs: 1000,
    practiceMode: "practice",
    sessionId: "s1",
  };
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

test("存储 key 固定为 kg:suansuan:v1", () => {
  assert.equal(SUANSUAN_STORAGE_KEY, "kg:suansuan:v1");
});

test("空/坏 JSON/坏 schema 一律回退空态", () => {
  for (const raw of [
    undefined,
    null,
    "",
    "{bad",
    JSON.stringify({ schemaVersion: 2 }),
    JSON.stringify([]),
  ]) {
    assert.deepEqual(parseSuansuanStorage(raw), emptySuansuanStorage());
  }
});

test("序列化往返保留 attempt/session/settings/lastConfig", () => {
  let storage = emptySuansuanStorage();
  storage = recordSuansuanAttempt(storage, attemptInput("ss-61-01-sum-01", 100, false));
  storage = recordSuansuanSession(storage, makeSession("s1", 200));
  storage = setSuansuanSettings(storage, { practiceMode: "timed" });
  storage = setSuansuanLastConfig(storage, assignmentConfig);

  const parsed = parseSuansuanStorage(JSON.stringify(storage));
  assert.equal(parsed.attempts["ss-61-01-sum-01"]?.length, 1);
  assert.equal(parsed.sessions.length, 1);
  assert.equal(parsed.settings.practiceMode, "timed");
  assert.deepEqual(parsed.lastConfig, assignmentConfig);
});

test("attempt 每题最多 20 条，保留最近", () => {
  let storage = emptySuansuanStorage();
  for (let index = 0; index < 25; index += 1) {
    storage = recordSuansuanAttempt(
      storage,
      attemptInput("ss-61-01-sum-01", index, index % 2 === 0),
    );
  }
  const attempts = storage.attempts["ss-61-01-sum-01"];
  assert.equal(attempts?.length, SUANSUAN_ATTEMPT_LIMIT);
  assert.equal(attempts?.[0]?.at, 5);
  assert.equal(attempts?.at(-1)?.at, 24);
});

test("session 最多 50 组、最新在前；重复 id 忽略", () => {
  let storage = emptySuansuanStorage();
  for (let index = 0; index < 55; index += 1) {
    storage = recordSuansuanSession(storage, makeSession(`s${index}`, index));
  }
  assert.equal(storage.sessions.length, SUANSUAN_SESSION_LIMIT);
  assert.equal(storage.sessions[0]?.id, "s54");
  assert.equal(storage.sessions.at(-1)?.id, "s5");

  const duplicate = storage.sessions[0];
  assert.notEqual(duplicate, undefined);
  if (duplicate === undefined) return;
  const unchanged = recordSuansuanSession(storage, duplicate);
  assert.equal(unchanged, storage);
  assert.equal(unchanged.sessions.length, SUANSUAN_SESSION_LIMIT);
});

test("所有更新不可变：输入对象不被修改", () => {
  const storage = recordSuansuanAttempt(
    emptySuansuanStorage(),
    attemptInput("ss-61-01-sum-01", 100, false),
  );
  const before = JSON.stringify(storage);
  const next = recordSuansuanAttempt(
    storage,
    attemptInput("ss-61-01-sum-01", 200, true),
  );
  assert.equal(JSON.stringify(storage), before);
  assert.notEqual(next, storage);
  assert.notEqual(next.attempts, storage.attempts);
  assert.notEqual(next.attempts["ss-61-01-sum-01"], storage.attempts["ss-61-01-sum-01"]);
  assert.notEqual(next.wrong, storage.wrong);
});

test("错题进出：答错累加，答对移出，firstWrongAt 保留", () => {
  let storage = emptySuansuanStorage();
  storage = recordSuansuanAttempt(storage, attemptInput("ss-61-01-sum-01", 100, false));
  assert.equal(storage.wrong["ss-61-01-sum-01"]?.wrongCount, 1);
  assert.equal(storage.wrong["ss-61-01-sum-01"]?.firstWrongAt, 100);

  storage = recordSuansuanAttempt(storage, attemptInput("ss-61-01-sum-01", 200, false));
  assert.equal(storage.wrong["ss-61-01-sum-01"]?.wrongCount, 2);
  assert.equal(storage.wrong["ss-61-01-sum-01"]?.firstWrongAt, 100);
  assert.equal(storage.wrong["ss-61-01-sum-01"]?.lastWrongAt, 200);

  storage = recordSuansuanAttempt(storage, attemptInput("ss-61-01-sum-01", 300, true));
  assert.equal(storage.wrong["ss-61-01-sum-01"], undefined);
  assert.equal(storage.attempts["ss-61-01-sum-01"]?.length, 3);
});

test("未知题 id：格式合法保留，格式非法忽略", () => {
  const validUnknown = recordSuansuanAttempt(
    emptySuansuanStorage(),
    attemptInput("ss-62-14-sum-01", 100, false),
  );
  assert.equal(validUnknown.attempts["ss-62-14-sum-01"]?.length, 1);
  assert.equal(validUnknown.wrong["ss-62-14-sum-01"]?.wrongCount, 1);
  assert.equal(typeFromQuestionId("ss-62-14-sum-01"), "sum");

  const storage = emptySuansuanStorage();
  const invalid = recordSuansuanAttempt(
    storage,
    attemptInput("bad-id", 100, false),
  );
  assert.equal(invalid, storage);
});

test("坏字段逐条丢弃，不清空其他有效记录", () => {
  const validAttempt: SuansuanAttempt = {
    at: 100,
    answer: { kind: "number", value: 5 },
    correct: true,
    elapsedMs: 2000,
    practiceMode: "practice",
    sessionId: "s1",
  };
  const parsed = parseSuansuanStorage({
    schemaVersion: 1,
    attempts: {
      "ss-61-01-sum-01": [
        validAttempt,
        { ...validAttempt, elapsedMs: -1 },
        { ...validAttempt, answer: { kind: "number", value: "x" } },
      ],
      "bad-id": [validAttempt],
    },
    sessions: [makeSession("s1", 100), { id: "broken" }],
    wrong: {
      "ss-61-01-sum-01": {
        questionId: "ss-61-01-sum-01",
        wrongCount: 2,
        firstWrongAt: 100,
        lastWrongAt: 200,
        lastAnswer: { kind: "number", value: 4 },
      },
      "ss-61-01-sum-02": {
        questionId: "ss-61-01-sum-02",
        wrongCount: 1,
        firstWrongAt: 300,
        lastWrongAt: 200,
        lastAnswer: { kind: "number", value: 4 },
      },
    },
    lastConfig: { mode: "nope" },
    settings: { practiceMode: "timed" },
  });
  assert.equal(parsed.attempts["ss-61-01-sum-01"]?.length, 1);
  assert.equal(parsed.attempts["bad-id"], undefined);
  assert.equal(parsed.sessions.length, 1);
  assert.equal(parsed.wrong["ss-61-01-sum-01"]?.wrongCount, 2);
  assert.equal(parsed.wrong["ss-61-01-sum-02"], undefined);
  assert.equal(parsed.lastConfig, null);
  assert.equal(parsed.settings.practiceMode, "timed");
});

test("lastConfig：review 可保留；坏字段回退 null", () => {
  const reviewConfig: SuansuanConfig = {
    mode: "review",
    practiceMode: "practice",
    cohort: "mixed",
    assignment: null,
    type: null,
    count: 2,
    seed: "review",
    ids: ["ss-61-01-sum-01", "ss-61-01-sum-02"],
  };
  const parsed = parseSuansuanStorage({
    schemaVersion: 1,
    attempts: {},
    sessions: [],
    wrong: {},
    lastConfig: reviewConfig,
    settings: { practiceMode: "practice" },
  });
  assert.deepEqual(parsed.lastConfig, reviewConfig);

  const invalid = parseSuansuanStorage({
    schemaVersion: 1,
    attempts: {},
    sessions: [],
    wrong: {},
    lastConfig: { ...reviewConfig, ids: ["bad-id"] },
    settings: { practiceMode: "practice" },
  });
  assert.equal(invalid.lastConfig, null);
});

test("review session（assignment/type 为 null）可解析；坏会话丢弃", () => {
  const reviewSession = {
    ...makeSession("s-review", 100),
    mode: "review" as const,
    cohort: "mixed" as const,
    assignment: null,
    type: null,
  };
  const parsed = parseSuansuanStorage({
    schemaVersion: 1,
    attempts: {},
    sessions: [
      reviewSession,
      { ...makeSession("s-bad", 200), correctCount: 99 },
    ],
    wrong: {},
    lastConfig: null,
    settings: { practiceMode: "practice" },
  });
  assert.equal(parsed.sessions.length, 1);
  assert.equal(parsed.sessions[0]?.id, "s-review");
});

test("settings 缺省/非法回退 practice", () => {
  const parsed = parseSuansuanStorage({
    schemaVersion: 1,
    attempts: {},
    sessions: [],
    wrong: {},
    lastConfig: null,
    settings: { practiceMode: "fast" },
  });
  assert.equal(parsed.settings.practiceMode, "practice");
});

test("mergeSuansuanStorage: 跨设备无损合并会话/作答，且新答对自动移出错题", () => {
  let server = emptySuansuanStorage();
  server = recordSuansuanAttempt(
    server,
    attemptInput("ss-61-01-sum-01", 100, false),
  );
  server = recordSuansuanAttempt(
    server,
    attemptInput("ss-61-01-sum-02", 150, false),
  );
  server = recordSuansuanSession(server, makeSession("s-mac", 160));

  let local = emptySuansuanStorage();
  local = recordSuansuanAttempt(
    local,
    { ...attemptInput("ss-61-01-sum-01", 300, true), sessionId: "s-ipad" },
  );
  local = recordSuansuanSession(local, makeSession("s-ipad", 310));

  const merged = mergeSuansuanStorage(server, local);
  assert.equal(merged.sessions.length, 2);
  assert.equal(merged.sessions[0]?.id, "s-ipad");
  assert.equal(merged.attempts["ss-61-01-sum-01"]?.length, 2);
  assert.equal(merged.wrong["ss-61-01-sum-01"], undefined);
  assert.equal(merged.wrong["ss-61-01-sum-02"]?.wrongCount, 1);
});
