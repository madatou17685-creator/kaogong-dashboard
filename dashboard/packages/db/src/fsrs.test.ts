import test from "node:test";
import assert from "node:assert/strict";
import { State } from "ts-fsrs";
import {
  FSRS_DAY_MS,
  computeDaysUntilExam,
  computeExamAwareMaxInterval,
  determineXingceFsrsRating,
  downgradeCorrectQuestionToHard,
  extractXingceStabilityDays,
  getCourseSpeedBudgetSec,
  migrateLegacyXingceToFsrsCard,
  parseFsrsCardJson,
  scheduleArsenalFsrsCard,
  scheduleXingceFsrsReview,
} from "./fsrs.ts";

test("fsrs: determineXingceFsrsRating 四档评分判定与顽固错题限制 Easy", () => {
  assert.equal(
    determineXingceFsrsRating({ correct: false, prevStreak: 2 }),
    "again",
  );
  assert.equal(
    determineXingceFsrsRating({
      correct: true,
      choice: "__GIVE_UP__",
      prevStreak: 0,
    }),
    "again",
  );
  assert.equal(
    determineXingceFsrsRating({
      correct: true,
      durationMs: 20_000,
      speedBudgetSec: 50,
      errorTags: ["蒙对"],
      prevStreak: 2,
    }),
    "hard",
  );
  assert.equal(
    determineXingceFsrsRating({
      correct: true,
      durationMs: 20_000,
      speedBudgetSec: 50,
      errorTags: ["大类定偏"],
      prevStreak: 1,
    }),
    "hard",
  );
  assert.equal(
    determineXingceFsrsRating({
      correct: true,
      durationMs: 76_000, // > 50s * 1.5
      speedBudgetSec: 50,
      prevStreak: 1,
    }),
    "hard",
  );
  assert.equal(
    determineXingceFsrsRating({
      correct: true,
      durationMs: 45_000,
      speedBudgetSec: 50,
      prevStreak: 0,
    }),
    "good",
  );
  assert.equal(
    determineXingceFsrsRating({
      correct: true,
      durationMs: 30_000, // <= 50s * 0.75
      speedBudgetSec: 50,
      prevStreak: 1,
      prevLeech: false,
    }),
    "easy",
  );
  // 顽固错题即使又快又对也不直接跳 Easy
  assert.equal(
    determineXingceFsrsRating({
      correct: true,
      durationMs: 20_000,
      speedBudgetSec: 50,
      prevStreak: 2,
      prevLeech: true,
    }),
    "good",
  );
});

test("fsrs: scheduleXingceFsrsReview 首答稳过不入队，Again/Hard/Good/Easy 间隔与稳定度演进", () => {
  const t0 = Date.parse("2026-10-01T00:00:00+08:00");

  // 首答限时独立做对不入队
  const freshGood = scheduleXingceFsrsReview({
    prevStreak: 0,
    prevDueAt: null,
    correct: true,
    durationMs: 40_000,
    speedBudgetSec: 60,
    at: t0,
  });
  assert.equal(freshGood.dueAt, null);
  assert.equal(freshGood.fsrsStateJson, null);
  assert.equal(freshGood.rating, "good");

  // 首答但标了「蒙对」→ Hard，进入短期复习队列
  const freshGuess = scheduleXingceFsrsReview({
    prevStreak: 0,
    prevDueAt: null,
    correct: true,
    durationMs: 30_000,
    speedBudgetSec: 60,
    errorTags: ["蒙对"],
    at: t0,
  });
  assert.equal(freshGuess.rating, "hard");
  assert.equal(freshGuess.streak, 0);
  assert.ok(freshGuess.dueAt !== null && freshGuess.dueAt <= t0 + 2 * FSRS_DAY_MS);

  // 首答答错 → Again，次日重测，lapses = 1
  const r0 = scheduleXingceFsrsReview({
    prevStreak: 0,
    prevDueAt: null,
    correct: false,
    at: t0,
  });
  assert.equal(r0.rating, "again");
  assert.equal(r0.streak, 0);
  assert.equal(r0.lapses, 1);
  assert.equal(r0.dueAt, t0 + FSRS_DAY_MS);
  assert.ok(r0.fsrsStateJson);

  // 在同一到期点对比 Hard / Good 演进
  const t1 = r0.dueAt!;
  const afterHard = scheduleXingceFsrsReview({
    prevStreak: r0.streak,
    prevDueAt: r0.dueAt,
    prevFsrsStateJson: r0.fsrsStateJson,
    prevLapses: r0.lapses,
    prevLeech: r0.leech,
    prevLastReviewAt: t0,
    correct: true,
    durationMs: 120_000, // 严重超时 → Hard
    speedBudgetSec: 60,
    at: t1,
  });
  const afterGood = scheduleXingceFsrsReview({
    prevStreak: r0.streak,
    prevDueAt: r0.dueAt,
    prevFsrsStateJson: r0.fsrsStateJson,
    prevLapses: r0.lapses,
    prevLeech: r0.leech,
    prevLastReviewAt: t0,
    correct: true,
    durationMs: 50_000,
    speedBudgetSec: 60,
    at: t1,
  });
  assert.equal(afterHard.rating, "hard");
  assert.equal(afterHard.streak, 0); // Hard 不推进 streak
  assert.equal(afterGood.rating, "good");
  assert.equal(afterGood.streak, 1);
  assert.ok((afterHard.intervalDays ?? 0) <= (afterGood.intervalDays ?? 0));

  // 从 streak=1 对比 Good vs Easy
  const t2 = afterGood.dueAt!;
  const secondGood = scheduleXingceFsrsReview({
    prevStreak: afterGood.streak,
    prevDueAt: afterGood.dueAt,
    prevFsrsStateJson: afterGood.fsrsStateJson,
    prevLapses: afterGood.lapses,
    prevLeech: afterGood.leech,
    prevLastReviewAt: t1,
    correct: true,
    durationMs: 50_000,
    speedBudgetSec: 60,
    at: t2,
  });
  const secondEasy = scheduleXingceFsrsReview({
    prevStreak: afterGood.streak,
    prevDueAt: afterGood.dueAt,
    prevFsrsStateJson: afterGood.fsrsStateJson,
    prevLapses: afterGood.lapses,
    prevLeech: afterGood.leech,
    prevLastReviewAt: t1,
    correct: true,
    durationMs: 25_000, // <= 60 * 0.75 → Easy
    speedBudgetSec: 60,
    at: t2,
  });
  assert.equal(secondGood.rating, "good");
  assert.equal(secondEasy.rating, "easy");
  assert.ok((secondEasy.intervalDays ?? 0) > (secondGood.intervalDays ?? 0));
  assert.ok((secondEasy.stabilityDays ?? 0) > (secondGood.stabilityDays ?? 0));

  // 连续 4 次按期 Good 最终稳定度递增并毕业出队
  let cur = r0;
  let now = t1;
  let lastStability = cur.stabilityDays ?? 0;
  let lastInterval = 0;
  for (let i = 1; i <= 4; i++) {
    cur = scheduleXingceFsrsReview({
      prevStreak: cur.streak,
      prevDueAt: cur.dueAt,
      prevFsrsStateJson: cur.fsrsStateJson,
      prevLapses: cur.lapses,
      prevLeech: cur.leech,
      prevLastReviewAt: i === 1 ? t0 : now - lastInterval * FSRS_DAY_MS,
      correct: true,
      durationMs: 50_000,
      speedBudgetSec: 60,
      at: now,
    });
    assert.ok((cur.stabilityDays ?? 0) > lastStability);
    lastStability = cur.stabilityDays ?? 0;
    if (i < 4) {
      assert.ok(cur.dueAt !== null);
      assert.ok((cur.intervalDays ?? 0) > lastInterval);
      lastInterval = cur.intervalDays ?? 0;
      now = cur.dueAt!;
    }
  }
  assert.equal(cur.graduated, true);
  assert.equal(cur.dueAt, null);

  // 同一天连刷 4 次 Good 不得虚假毕业
  let spam = r0;
  let spamNow = t0 + 60 * 60 * 1000;
  for (let i = 1; i <= 4; i++) {
    spam = scheduleXingceFsrsReview({
      prevStreak: spam.streak,
      prevDueAt: spam.dueAt,
      prevFsrsStateJson: spam.fsrsStateJson,
      prevLapses: spam.lapses,
      prevLeech: spam.leech,
      prevLastReviewAt: spamNow - 60 * 60 * 1000,
      correct: true,
      durationMs: 50_000,
      speedBudgetSec: 60,
      at: spamNow,
    });
    spamNow += 60 * 60 * 1000;
  }
  assert.equal(spam.graduated, false);
  assert.ok(spam.dueAt !== null);
});

test("fsrs: 顽固错题 Leech 触发（lapses >= 3）与连续 3 次干净答对解除", () => {
  const t0 = Date.parse("2026-10-01T00:00:00+08:00");
  let cur = scheduleXingceFsrsReview({
    prevStreak: 0,
    prevDueAt: null,
    correct: false,
    at: t0,
  });
  assert.equal(cur.leech, false);
  assert.equal(cur.lapses, 1);

  cur = scheduleXingceFsrsReview({
    prevStreak: cur.streak,
    prevDueAt: cur.dueAt,
    prevFsrsStateJson: cur.fsrsStateJson,
    prevLapses: cur.lapses,
    prevLeech: cur.leech,
    prevLastReviewAt: t0,
    correct: false,
    at: t0 + FSRS_DAY_MS,
  });
  assert.equal(cur.leech, false);
  assert.equal(cur.lapses, 2);

  cur = scheduleXingceFsrsReview({
    prevStreak: cur.streak,
    prevDueAt: cur.dueAt,
    prevFsrsStateJson: cur.fsrsStateJson,
    prevLapses: cur.lapses,
    prevLeech: cur.leech,
    prevLastReviewAt: t0 + FSRS_DAY_MS,
    correct: false,
    at: t0 + 2 * FSRS_DAY_MS,
  });
  assert.equal(cur.leech, true);
  assert.equal(cur.lapses, 3);

  // 第 1、2 次答对仍保持 leech
  let now = t0 + 3 * FSRS_DAY_MS;
  for (let i = 1; i <= 2; i++) {
    cur = scheduleXingceFsrsReview({
      prevStreak: cur.streak,
      prevDueAt: cur.dueAt,
      prevFsrsStateJson: cur.fsrsStateJson,
      prevLapses: cur.lapses,
      prevLeech: cur.leech,
      correct: true,
      durationMs: 40_000,
      speedBudgetSec: 60,
      at: now,
    });
    assert.equal(cur.leech, true);
    now = cur.dueAt!;
  }

  // 第 3 次干净答对解除 leech
  cur = scheduleXingceFsrsReview({
    prevStreak: cur.streak,
    prevDueAt: cur.dueAt,
    prevFsrsStateJson: cur.fsrsStateJson,
    prevLapses: cur.lapses,
    prevLeech: cur.leech,
    correct: true,
    durationMs: 40_000,
    speedBudgetSec: 60,
    at: now,
  });
  assert.equal(cur.leech, false);
  assert.equal(cur.streak, 3);
});

test("fsrs: 考期倒计时 ≤ 30 天动态收紧 maximum_interval，且顽固错题更紧", () => {
  const nowMs = Date.parse("2026-11-16T08:00:00+08:00");

  // 未设置或 > 30 天不收紧
  assert.equal(
    computeExamAwareMaxInterval({ examDate: null, nowMs }).clamped,
    false,
  );
  assert.equal(
    computeExamAwareMaxInterval({ examDate: "2027-01-15", nowMs }).clamped,
    false,
  );

  // 距考期 20 / 7 / 3 / 1 天
  const c20 = computeExamAwareMaxInterval({ examDate: "2026-12-06", nowMs });
  assert.equal(c20.clamped, true);
  assert.ok(c20.maxIntervalDays < c20.daysUntilExam!);

  const c20Leech = computeExamAwareMaxInterval({
    examDate: "2026-12-06",
    nowMs,
    isLeech: true,
  });
  assert.ok(c20Leech.maxIntervalDays <= c20.maxIntervalDays);

  const c7 = computeExamAwareMaxInterval({ examDate: "2026-11-23", nowMs });
  assert.equal(c7.clamped, true);
  assert.ok(c7.maxIntervalDays >= 1 && c7.maxIntervalDays < 7);

  const c3 = computeExamAwareMaxInterval({ examDate: "2026-11-19", nowMs });
  assert.equal(c3.maxIntervalDays, 1);

  const c1 = computeExamAwareMaxInterval({ examDate: "2026-11-17", nowMs });
  assert.equal(c1.maxIntervalDays, 1);

  // 已过考期安全回退不崩溃
  const past = computeExamAwareMaxInterval({ examDate: "2026-11-01", nowMs });
  assert.equal(past.clamped, false);
  assert.ok((past.daysUntilExam ?? 0) < 0);
  assert.equal(computeDaysUntilExam("2026-02-31", nowMs), null);

  // 端到端调度：即便旧卡稳定度很高，考前 10 天也绝不排到考后
  const examDate = "2026-11-26";
  const examMs = Date.parse(`${examDate}T00:00:00+08:00`);
  const legacy = migrateLegacyXingceToFsrsCard({
    dueAt: nowMs,
    streak: 3,
    lastReviewAt: nowMs - 14 * FSRS_DAY_MS,
  });
  const clamped = scheduleXingceFsrsReview({
    prevStreak: 2,
    prevDueAt: nowMs,
    prevFsrsStateJson: JSON.stringify(legacy),
    prevLastReviewAt: nowMs - 14 * FSRS_DAY_MS,
    correct: true,
    durationMs: 20_000,
    speedBudgetSec: 60,
    examDate,
    at: nowMs,
  });
  assert.equal(clamped.examClamped, true);
  assert.ok(clamped.dueAt !== null && clamped.dueAt < examMs);
});

test("fsrs: 存量迁移、损坏 JSON 容错、downgradeCorrectQuestionToHard 与速算/课程预算", () => {
  const now = Date.parse("2026-10-10T00:00:00+08:00");
  assert.equal(
    determineXingceFsrsRating({
      correct: true,
      durationMs: 25_000,
      speedBudgetSec: 60,
      errorTags: ["力度/辨析"],
      prevStreak: 0,
    }),
    "hard",
  );
  assert.equal(
    determineXingceFsrsRating({
      correct: true,
      durationMs: 25_000,
      speedBudgetSec: 60,
      errorTags: ["推理方向"],
      prevStreak: 0,
    }),
    "hard",
  );
  assert.equal(parseFsrsCardJson("{bad"), null);
  assert.equal(parseFsrsCardJson('{"due":123}'), null);
  assert.equal(parseFsrsCardJson(null), null);

  for (const [streak, expectedState] of [
    [0, State.Relearning],
    [1, State.Review],
    [2, State.Review],
    [3, State.Review],
  ] as const) {
    const card = migrateLegacyXingceToFsrsCard({
      dueAt: now + 3 * FSRS_DAY_MS,
      streak,
    });
    assert.equal(card.state, expectedState);
    assert.ok(card.stability >= 1);
  }

  const inferred = extractXingceStabilityDays({
    fsrsStateJson: null,
    dueAt: now + 7 * FSRS_DAY_MS,
    streak: 2,
    lastReviewAt: now,
  });
  assert.equal(inferred.stabilityDays, 7);

  const downgraded = downgradeCorrectQuestionToHard({
    prevStreak: 2,
    prevDueAt: now + 10 * FSRS_DAY_MS,
    prevLastReviewAt: now - 30_000, // 刚答完标「蒙对」
    at: now,
  });
  assert.equal(downgraded.rating, "hard");
  assert.equal(downgraded.streak, 1);
  assert.ok(downgraded.dueAt !== null && downgraded.dueAt < now + 10 * FSRS_DAY_MS);

  const arsenal = scheduleArsenalFsrsCard(undefined, "easy", now);
  assert.ok(arsenal.intervalDays >= 2);
  assert.ok(arsenal.stabilityDays > 0);
  assert.equal(getCourseSpeedBudgetSec("ziliaofenxi"), 80);
  assert.equal(getCourseSpeedBudgetSec("shutui"), 60);
});

test("fsrs: 答错后同日当场重做改对不得推至 3 天后或推进 streak", () => {
  const t0 = Date.parse("2026-12-24T20:00:00+08:00");
  const wrong = scheduleXingceFsrsReview({
    prevStreak: 0,
    prevDueAt: null,
    correct: false,
    at: t0,
  });
  assert.equal(wrong.rating, "again");
  assert.equal(wrong.lapses, 1);
  assert.equal(wrong.intervalDays, 1);

  const sameDayRedo = scheduleXingceFsrsReview({
    prevStreak: wrong.streak,
    prevDueAt: wrong.dueAt,
    prevFsrsStateJson: wrong.fsrsStateJson,
    prevLapses: wrong.lapses,
    prevLeech: wrong.leech,
    prevLastReviewAt: t0,
    correct: true,
    durationMs: 30_000,
    speedBudgetSec: 75,
    at: t0 + 2 * 60 * 1000,
  });
  assert.equal(sameDayRedo.streak, 0);
  assert.equal(sameDayRedo.intervalDays, 1);
  assert.equal(sameDayRedo.dueAt, t0 + 2 * 60 * 1000 + FSRS_DAY_MS);
  assert.equal(sameDayRedo.graduated, false);
});
