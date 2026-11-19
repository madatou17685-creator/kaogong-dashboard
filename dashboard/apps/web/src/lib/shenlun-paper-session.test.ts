import test from "node:test";
import assert from "node:assert/strict";
import {
  abandonPaperSession,
  completePaperSession,
  emptyShenlunPaperSessions,
  formatShenlunPaperElapsed,
  getShenlunPaperSessionCoverage,
  mergeShenlunPaperSessions,
  parseShenlunPaperSessions,
  startPaperSession,
  touchPaperSession,
  type ShenlunPaperQuestionIdentity,
} from "./shenlun-paper-session.ts";
import {
  emptyShenlunProgress,
  type ShenlunAttempt,
} from "./shenlun-learning.ts";

const PAPER = "test-paper";

function attempt(
  questionKey: string,
  submittedAt: number,
  questionHash = "hash",
  rubricVersion = "r1",
): ShenlunAttempt {
  return {
    attemptId: `${questionKey}-${submittedAt}`,
    questionKey,
    questionHash,
    rubricVersion,
    answerText: "TEST",
    logicalCharacterCount: 4,
    usedCellCount: 4,
    startedAt: submittedAt - 100,
    submittedAt,
    durationSeconds: 100,
    reviews: {},
    reviewCompletedAt: null,
  };
}

const QUESTIONS: ShenlunPaperQuestionIdentity[] = [
  { questionKey: `${PAPER}/q1`, questionHash: "hash", rubricVersion: "r1" },
  { questionKey: `${PAPER}/q2`, questionHash: "hash", rubricVersion: "r1" },
  { questionKey: `${PAPER}/q3`, questionHash: "hash", rubricVersion: "r1" },
  { questionKey: `${PAPER}/q4`, questionHash: "hash", rubricVersion: "r1" },
];

test("parse：坏 JSON / 非 v1 / 坏记录逐条丢弃", () => {
  assert.deepEqual(parseShenlunPaperSessions(null), emptyShenlunPaperSessions());
  assert.deepEqual(
    parseShenlunPaperSessions("{bad"),
    emptyShenlunPaperSessions(),
  );
  assert.deepEqual(
    parseShenlunPaperSessions(JSON.stringify({ schemaVersion: 2 })),
    emptyShenlunPaperSessions(),
  );

  const parsed = parseShenlunPaperSessions(
    JSON.stringify({
      schemaVersion: 1,
      active: {
        ok: {
          sessionId: "s-1",
          paperId: "p-1",
          startedAt: 100,
          lastQuestionId: "q1",
        },
        emptySession: {
          sessionId: "",
          paperId: "p-2",
          startedAt: 100,
        },
        badTime: {
          sessionId: "s-3",
          paperId: "p-3",
          startedAt: "100",
        },
      },
      completed: {
        ok: {
          sessionId: "s-4",
          paperId: "p-4",
          startedAt: 100,
          completedAt: 200,
        },
        beforeStart: {
          sessionId: "s-5",
          paperId: "p-5",
          startedAt: 300,
          completedAt: 200,
        },
      },
    }),
  );
  assert.deepEqual(Object.keys(parsed.active), ["p-1"]);
  assert.deepEqual(Object.keys(parsed.completed), ["p-4"]);
  assert.equal(parsed.active["p-1"]?.lastQuestionId, "q1");
});

test("start：写入新 sessionId、lastQuestionId=null；多卷 active 并存", () => {
  const started = startPaperSession(emptyShenlunPaperSessions(), PAPER, 1000);
  assert.equal(started.active[PAPER]?.sessionId, `${PAPER}-1000`);
  assert.equal(started.active[PAPER]?.startedAt, 1000);
  assert.equal(started.active[PAPER]?.lastQuestionId, null);
  const second = startPaperSession(started, "other-paper", 2000);
  assert.deepEqual(Object.keys(second.active).sort(), ["other-paper", PAPER]);
});

test("touch：只更新已有 active；不存在时不创建", () => {
  const started = startPaperSession(emptyShenlunPaperSessions(), PAPER, 1000);
  const touched = touchPaperSession(started, PAPER, "q2");
  assert.equal(touched.active[PAPER]?.lastQuestionId, "q2");
  const missing = touchPaperSession(touched, "missing", "q1");
  assert.equal(missing, touched);
  assert.equal(touchPaperSession(touched, PAPER, "q2"), touched);
});

test("complete：active 移入 completed、保留 startedAt；重复完成 no-op", () => {
  const started = startPaperSession(emptyShenlunPaperSessions(), PAPER, 1000);
  const completed = completePaperSession(started, PAPER, 5000);
  assert.equal(completed.active[PAPER], undefined);
  assert.equal(completed.completed[PAPER]?.startedAt, 1000);
  assert.equal(completed.completed[PAPER]?.completedAt, 5000);
  assert.equal(completePaperSession(completed, PAPER, 6000), completed);
});

test("coverage：只算 startedAt 之后且当前版本 attempt；stale 不计", () => {
  const sessions = startPaperSession(emptyShenlunPaperSessions(), PAPER, 1000);
  const progress = emptyShenlunProgress();
  progress.attempts[`${PAPER}/q1`] = [attempt(`${PAPER}/q1`, 900)];
  progress.attempts[`${PAPER}/q2`] = [attempt(`${PAPER}/q2`, 1500)];
  progress.attempts[`${PAPER}/q3`] = [
    attempt(`${PAPER}/q3`, 1600, "old-hash", "r1"),
  ];
  progress.attempts[`${PAPER}/q4`] = [
    attempt(`${PAPER}/q4`, 1700, "hash", "old-rubric"),
  ];

  const coverage = getShenlunPaperSessionCoverage({
    sessions,
    paperId: PAPER,
    questions: QUESTIONS,
    progress,
  });
  assert.deepEqual(coverage.coveredQuestionKeys, [`${PAPER}/q2`]);
  assert.equal(coverage.covered, 1);
  assert.equal(coverage.total, 4);
  assert.equal(coverage.nextQuestionKey, `${PAPER}/q1`);
  assert.equal(coverage.nextQuestionId, "q1");
});

test("coverage：没有 active 时返回 0/4 和第一题", () => {
  const coverage = getShenlunPaperSessionCoverage({
    sessions: emptyShenlunPaperSessions(),
    paperId: PAPER,
    questions: QUESTIONS,
    progress: emptyShenlunProgress(),
  });
  assert.equal(coverage.session, null);
  assert.equal(coverage.covered, 0);
  assert.equal(coverage.nextQuestionId, "q1");
});

test("format：mm:ss 与 h:mm:ss", () => {
  assert.equal(formatShenlunPaperElapsed(1000, 1000), "00:00");
  assert.equal(formatShenlunPaperElapsed(1000, 61_000), "01:00");
  assert.equal(formatShenlunPaperElapsed(1000, 3_661_000), "1:01:00");
});

test("合并整卷会话：active 取新、completed 取新、已完成不再保留旧 active", () => {
  const left = startPaperSession(emptyShenlunPaperSessions(), PAPER, 1_000);
  const right = startPaperSession(emptyShenlunPaperSessions(), PAPER, 2_000);
  const merged = mergeShenlunPaperSessions(left, right);
  assert.equal(merged.active[PAPER]?.startedAt, 2_000);

  const completed = completePaperSession(merged, PAPER, 3_000);
  const replayed = mergeShenlunPaperSessions(merged, completed);
  assert.equal(replayed.active[PAPER], undefined);
  assert.equal(replayed.completed[PAPER]?.completedAt, 3_000);
  assert.deepEqual(
    mergeShenlunPaperSessions(replayed, replayed),
    replayed,
  );
});

test("abandon：只删 active，保留 completed，且幂等", () => {
  const completed = completePaperSession(
    startPaperSession(emptyShenlunPaperSessions(), PAPER, 100),
    PAPER,
    200,
  );
  const restarted = startPaperSession(completed, PAPER, 300);
  const abandoned = abandonPaperSession(restarted, PAPER);
  assert.equal(abandoned.active[PAPER], undefined);
  assert.equal(abandoned.completed[PAPER]?.completedAt, 200);
  assert.equal(abandonPaperSession(abandoned, PAPER), abandoned);
});
