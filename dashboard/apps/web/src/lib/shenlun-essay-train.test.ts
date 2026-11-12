import test from "node:test";
import assert from "node:assert/strict";
import {
  SHENLUN_ESSAY_DRILLS,
  findShenlunEssayDrill,
  shenlunEssayDrillsByProvince,
  shenlunEssaySkeletonIndex,
  shenlunEssayThemeIndex,
  type ShenlunEssayRoleKey,
} from "@kg/tutorial/shenlun-essay-drills";
import {
  SHENLUN_ESSAY_TRAIN_MAX_ATTEMPTS,
  buildShenlunEssayTrainStats,
  clearShenlunEssayTrainDraft,
  countShenlunEssayWords,
  createEmptyShenlunEssayTrainStore,
  evaluateShenlunEssayTrainAttempt,
  latestShenlunEssayTrainAttempt,
  latestShenlunEssayTrainStepCorrect,
  parseShenlunEssayTrainStore,
  readShenlunEssayTrainEntry,
  recordShenlunEssayTrainStep,
  saveShenlunEssayTrainDraft,
  serializeShenlunEssayTrainStore,
  submitShenlunEssayTrainAttempt,
} from "./shenlun-essay-train.ts";

const drill = findShenlunEssayDrill("jiangsu-a-2025/q4");
if (!drill) throw new Error("缺少 2025 训练题");
const drillFixture = drill;
const questionKey = drillFixture.questionKey;

function passAllStepsFor(
  target: typeof drillFixture,
  store = createEmptyShenlunEssayTrainStore(),
  now = 1000,
) {
  let next = recordShenlunEssayTrainStep(
    store,
    target.questionKey,
    "step1",
    { choice: shenlunEssayThemeIndex(target.themeType) },
    true,
    now,
  );
  const roles: Partial<Record<ShenlunEssayRoleKey, number[]>> = {};
  for (const key of ["material", "topic", "limit", "task"] as const) {
    roles[key] = target.chunks.reduce<number[]>(
      (indices, chunk, index) => {
        if (chunk.role === key) indices.push(index);
        return indices;
      },
      [],
    );
  }
  next = recordShenlunEssayTrainStep(
    next,
    target.questionKey,
    "step2",
    { roles },
    true,
    now + 1,
  );
  next = recordShenlunEssayTrainStep(
    next,
    target.questionKey,
    "step3",
    { choice: shenlunEssaySkeletonIndex(target.themeType) },
    true,
    now + 2,
  );
  return next;
}

function passAllSteps(store = createEmptyShenlunEssayTrainStore(), now = 1000) {
  return passAllStepsFor(drillFixture, store, now);
}

test("坏数据回退空态，schema 不匹配也回退", () => {
  assert.deepEqual(parseShenlunEssayTrainStore(null), createEmptyShenlunEssayTrainStore());
  assert.deepEqual(
    parseShenlunEssayTrainStore("{not-json"),
    createEmptyShenlunEssayTrainStore(),
  );
  assert.deepEqual(
    parseShenlunEssayTrainStore(JSON.stringify({ schemaVersion: 99, entries: {} })),
    createEmptyShenlunEssayTrainStore(),
  );
});

test("步骤只升不降：先错后对，passed 仍为 true", () => {
  const correctChoice = shenlunEssayThemeIndex(drillFixture.themeType);
  let store = recordShenlunEssayTrainStep(
    createEmptyShenlunEssayTrainStore(),
    questionKey,
    "step1",
    { choice: 0 === correctChoice ? 1 : 0 },
    false,
    1000,
  );
  store = recordShenlunEssayTrainStep(
    store,
    questionKey,
    "step1",
    { choice: correctChoice },
    true,
    1001,
  );
  const entry = readShenlunEssayTrainEntry(store, questionKey);
  assert.equal(entry?.step1?.passed, true);
  assert.equal(latestShenlunEssayTrainStepCorrect(entry, drillFixture, "step1"), true);
});

test("错题按最近一次：先对后错，完成保留但进入错题", () => {
  const correctChoice = shenlunEssayThemeIndex(drillFixture.themeType);
  let store = passAllSteps();
  store = recordShenlunEssayTrainStep(
    store,
    questionKey,
    "step1",
    { choice: (correctChoice + 1) % 5 },
    false,
    2000,
  );
  const entry = readShenlunEssayTrainEntry(store, questionKey);
  assert.equal(entry?.step1?.passed, true);
  assert.equal(latestShenlunEssayTrainStepCorrect(entry, drillFixture, "step1"), false);
  const stats = buildShenlunEssayTrainStats(store, SHENLUN_ESSAY_DRILLS);
  assert.equal(stats.done, 1);
  assert.equal(stats.wrongCount, 1);
  assert.deepEqual(stats.wrong[0]?.steps, ["step1"]);
});

test("草稿保存、读取、清空", () => {
  let store = saveShenlunEssayTrainDraft(
    createEmptyShenlunEssayTrainStore(),
    questionKey,
    "第一段",
    1000,
  );
  assert.equal(readShenlunEssayTrainEntry(store, questionKey)?.draft, "第一段");
  assert.equal(
    readShenlunEssayTrainEntry(store, questionKey)?.draftUpdatedAt,
    1000,
  );
  store = clearShenlunEssayTrainDraft(store, questionKey, 2000);
  assert.equal(readShenlunEssayTrainEntry(store, questionKey)?.draft, "");
});

test("提交最多保留 10 次，latest 取最后一次", () => {
  let store = createEmptyShenlunEssayTrainStore();
  for (let index = 0; index < SHENLUN_ESSAY_TRAIN_MAX_ATTEMPTS + 2; index += 1) {
    const result = submitShenlunEssayTrainAttempt(
      store,
      questionKey,
      `第 ${index} 次`,
      { id: `a-${index}`, now: 1000 + index },
    );
    store = result.store;
  }
  const entry = readShenlunEssayTrainEntry(store, questionKey);
  assert.equal(entry?.attempts.length, SHENLUN_ESSAY_TRAIN_MAX_ATTEMPTS);
  assert.equal(latestShenlunEssayTrainAttempt(entry)?.id, "a-11");
  assert.equal(entry?.draft, "第 11 次");
  assert.equal(countShenlunEssayWords("第 11 次"), 4);
});

test("自评「需复习」进入待重写，改成已掌握后移除", () => {
  let store = submitShenlunEssayTrainAttempt(
    createEmptyShenlunEssayTrainStore(),
    questionKey,
    "一篇完整的训练作文。",
    { id: "a-1", now: 1000 },
  ).store;
  store = evaluateShenlunEssayTrainAttempt(store, questionKey, "wrong", {
    attemptId: "a-1",
  });
  let stats = buildShenlunEssayTrainStats(store, SHENLUN_ESSAY_DRILLS);
  assert.equal(stats.written, 1);
  assert.equal(stats.redoCount, 1);
  assert.equal(stats.attempts, 1);

  store = evaluateShenlunEssayTrainAttempt(store, questionKey, "correct", {
    attemptId: "a-1",
  });
  stats = buildShenlunEssayTrainStats(store, SHENLUN_ESSAY_DRILLS);
  assert.equal(stats.redoCount, 0);
});

test("空文本不生成提交", () => {
  const result = submitShenlunEssayTrainAttempt(
    createEmptyShenlunEssayTrainStore(),
    questionKey,
    "   ",
  );
  assert.equal(result.attempt, null);
  assert.equal(
    readShenlunEssayTrainEntry(result.store, questionKey),
    null,
  );
});

test("统计按主题类型分组，未开始不计入已写", () => {
  const store = passAllSteps();
  const stats = buildShenlunEssayTrainStats(
    store,
    shenlunEssayDrillsByProvince("jiangsu-a"),
  );
  assert.equal(stats.total, 6);
  assert.equal(stats.done, 1);
  assert.equal(stats.written, 0);
  assert.equal(stats.attempts, 0);
  const single = stats.byTheme.find((item) => item.themeType === "单主题多维度");
  assert.deepEqual(single, { themeType: "单主题多维度", total: 1, done: 1 });
});

test("坏 roles 数据被清洗成合法下标", () => {
  const raw = JSON.stringify({
    schemaVersion: 1,
    entries: {
      [questionKey]: {
        step2: {
          roles: { topic: [3, 1, 1, "x", -1, 2.5] },
          passed: true,
          at: 1000,
        },
        draft: "",
        draftUpdatedAt: 0,
        attempts: [],
      },
    },
  });
  const store = parseShenlunEssayTrainStore(raw);
  assert.deepEqual(
    readShenlunEssayTrainEntry(store, questionKey)?.step2?.roles?.topic,
    [1, 3],
  );
});

test("序列化往返保真", () => {
  const store = passAllSteps(
    saveShenlunEssayTrainDraft(
      createEmptyShenlunEssayTrainStore(),
      questionKey,
      "草稿",
      900,
    ),
    1000,
  );
  const parsed = parseShenlunEssayTrainStore(
    serializeShenlunEssayTrainStore(store),
  );
  assert.deepEqual(parsed, store);
});

test("两省训练统计与存储隔离：浙江记录不进江苏分母", () => {
  const jiangsuDrills = shenlunEssayDrillsByProvince("jiangsu-a");
  const zhejiangDrills = shenlunEssayDrillsByProvince("zhejiang-a");
  assert.equal(jiangsuDrills.length, 6);
  assert.equal(zhejiangDrills.length, 5);

  const zhejiangDrill = findShenlunEssayDrill("zhejiang-a-2026/q3");
  assert.ok(zhejiangDrill);
  let store = passAllStepsFor(zhejiangDrill);
  store = submitShenlunEssayTrainAttempt(
    store,
    zhejiangDrill.questionKey,
    "浙江训练作文。",
    { id: "zj-1", now: 2000 },
  ).store;

  const zhejiangStats = buildShenlunEssayTrainStats(store, zhejiangDrills);
  const jiangsuStats = buildShenlunEssayTrainStats(store, jiangsuDrills);
  assert.equal(zhejiangStats.total, 5);
  assert.equal(zhejiangStats.done, 1);
  assert.equal(zhejiangStats.written, 1);
  assert.equal(jiangsuStats.total, 6);
  assert.equal(jiangsuStats.done, 0);
  assert.equal(jiangsuStats.written, 0);
  assert.ok(readShenlunEssayTrainEntry(store, "zhejiang-a-2026/q3"));
  assert.equal(
    readShenlunEssayTrainEntry(store, "jiangsu-a-2025/q4"),
    null,
  );
  assert.equal(
    readShenlunEssayTrainEntry(store, "zhejiang-a-2025/q3"),
    null,
    "浙江 2026 Q3 不得串到 2025 Q3",
  );
});
