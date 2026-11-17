import test from "node:test";
import assert from "node:assert/strict";
import {
  buildReviewCollection,
  buildTutorialStats,
  clearAnswerInProgress,
  clearAnswersInProgress,
  clearErrorTagsInProgress,
  emptyProgress,
  filterReviewItemsByErrorTag,
  formatDurationMs,
  formatReviewDueLabel,
  formatReviewScheduledLabel,
  isReviewDue,
  latestAttempt,
  parseProgress,
  resolveContinuePage,
  reviewDueAt,
  selectContinueTarget,
  setAnswerInProgress,
  setDraftInProgress,
  setErrorTagsInProgress,
  summarizePageLearning,
  summarizePageQuestions,
  toggleExcludedKey,
  type TutorialErrorTag,
  type TutorialLearningCatalog,
} from "./tutorial-learning.ts";

const NOW = 1_700_000_000_000;
const DAY_MS = 24 * 60 * 60 * 1000;

const CATALOG: TutorialLearningCatalog = {
  tutorials: [
    {
      tutorialKey: "alpha",
      title: "教程 A",
      subtitle: null,
      basePath: "/tutorials/alpha",
      defaultPageId: "alpha-c1-p1",
      totalPages: 2,
      importedPages: 2,
      exampleCount: 2,
      pdfPageCount: 0,
      fetchedAt: null,
      buildCommand: "npm run tutorial:build -- --tutorial alpha --all",
      available: true,
      pages: [
        {
          pageId: "alpha-c1-p1",
          title: "第一页",
          pageNumber: 1,
          chapterTitle: "第一章",
          groupTitle: null,
          blocks: [
            { id: "alpha-q1", type: "example-reveal", title: "题 1" },
            { id: "alpha-q2", type: "example-reveal", title: "题 2" },
            {
              id: "alpha-arg",
              type: "argument-structure",
              title: "结构拆解",
            },
          ],
        },
        {
          pageId: "alpha-c1-p2",
          title: "第二页",
          pageNumber: 2,
          chapterTitle: "第一章",
          groupTitle: null,
          blocks: [
            { id: "alpha-q3", type: "example-reveal", title: "题 3" },
          ],
        },
      ],
    },
    {
      tutorialKey: "beta",
      title: "教程 B",
      subtitle: null,
      basePath: "/tutorials/beta",
      defaultPageId: "beta-c1-p1",
      totalPages: 1,
      importedPages: 1,
      exampleCount: 0,
      pdfPageCount: 0,
      fetchedAt: null,
      buildCommand: "npm run tutorial:build -- --tutorial beta --all",
      available: true,
      pages: [
        {
          pageId: "beta-c1-p1",
          title: "B 第一页",
          pageNumber: 1,
          chapterTitle: null,
          groupTitle: null,
          blocks: [],
        },
      ],
    },
  ],
};

const V1 = {
  lastPageId: "alpha-c1-p2",
  pages: { "alpha-c1-p1": { readAt: 100, percent: 100 } },
  answers: {
    "alpha-q1": { choice: "A", correct: false, at: 10 },
    "alpha-q2": { choice: "B", correct: true, at: 20 },
  },
  bookmarks: ["alpha-c1-p1"],
  favorites: ["alpha-q1"],
  notes: { "alpha-arg": { text: "结构笔记", updatedAt: 5 } },
  annotations: {
    "alpha-q1": {
      strokes: [
        {
          points: [
            [0.1, 0.1],
            [0.2, 0.2],
          ],
          color: "#2DD4BF",
          width: 0.004,
        },
      ],
      updatedAt: 6,
    },
  },
};

test("迁移：空数据返回 v3 空态（errorTags 为空对象）", () => {
  const progress = parseProgress(null);
  assert.equal(progress.schemaVersion, 3);
  assert.equal(progress.lastPageId, null);
  assert.equal(progress.lastVisitedAt, null);
  assert.deepEqual(progress.attempts, {});
  assert.deepEqual(progress.drafts, {});
  assert.deepEqual(progress.errorTags, {});
});

test("迁移：完整 v1 数据保留所有已知字段并补 errorTags", () => {
  const progress = parseProgress(JSON.stringify(V1));
  assert.equal(progress.schemaVersion, 3);
  assert.equal(progress.lastPageId, "alpha-c1-p2");
  assert.deepEqual(progress.pages, V1.pages);
  assert.deepEqual(progress.answers, V1.answers);
  assert.deepEqual(progress.bookmarks, V1.bookmarks);
  assert.deepEqual(progress.favorites, V1.favorites);
  assert.deepEqual(progress.notes, V1.notes);
  assert.deepEqual(progress.annotations, V1.annotations);
  assert.deepEqual(progress.errorTags, {});
  assert.equal(progress.drafts ? Object.keys(progress.drafts).length : -1, 0);
});

test("迁移：v2 数据无损升级到 v3", () => {
  const v2 = {
    schemaVersion: 2,
    lastPageId: "alpha-c1-p2",
    lastVisitedAt: 99,
    pages: { "alpha-c1-p1": { readAt: 100, percent: 80 } },
    answers: { "alpha-q1": { choice: "A", correct: false, at: 10 } },
    attempts: {
      "alpha-q1": [
        { choice: "A", correct: false, at: 10, attempt: 1 },
        { choice: "B", correct: true, at: 20, attempt: 2, durationMs: 12_000 },
      ],
    },
    drafts: {},
    bookmarks: ["alpha-c1-p1"],
    favorites: ["alpha-q1"],
    notes: { "alpha-arg": { text: "保留", updatedAt: 5 } },
    annotations: {},
  };
  const progress = parseProgress(JSON.stringify(v2));
  assert.equal(progress.schemaVersion, 3);
  assert.equal(progress.lastVisitedAt, 99);
  assert.deepEqual(progress.pages, v2.pages);
  assert.deepEqual(progress.answers, v2.answers);
  assert.deepEqual(progress.attempts, v2.attempts);
  assert.deepEqual(progress.bookmarks, v2.bookmarks);
  assert.deepEqual(progress.favorites, v2.favorites);
  assert.deepEqual(progress.notes, v2.notes);
  assert.deepEqual(progress.errorTags, {});
});

test("迁移：v1 answers 恰好补 1 条 attempt，保留 choice/correct/at", () => {
  const progress = parseProgress(JSON.stringify(V1));
  assert.equal(progress.attempts["alpha-q1"]?.length, 1);
  assert.equal(progress.attempts["alpha-q1"]?.[0]?.attempt, 1);
  assert.equal(progress.attempts["alpha-q1"]?.[0]?.choice, "A");
  assert.equal(progress.attempts["alpha-q1"]?.[0]?.correct, false);
  assert.equal(progress.attempts["alpha-q1"]?.[0]?.at, 10);
  assert.equal(progress.attempts["alpha-q2"]?.length, 1);
});

test("迁移：已 v2/v3 不重复补 attempts", () => {
  for (const schemaVersion of [2, 3]) {
    const progress = parseProgress(
      JSON.stringify({
        schemaVersion,
        lastPageId: null,
        answers: {
          "alpha-q1": { choice: "A", correct: false, at: 10 },
        },
        attempts: {},
      }),
    );
    assert.equal(progress.schemaVersion, 3);
    assert.deepEqual(progress.attempts, {}, `v${schemaVersion}`);
  }
});

test("迁移：坏 JSON 返回空态；坏字段不连带清空其他字段", () => {
  assert.equal(parseProgress("{bad").schemaVersion, 3);
  const progress = parseProgress(
    JSON.stringify({
      answers: { bad: { choice: 3 } },
      notes: { "alpha-arg": { text: "保留", updatedAt: 1 } },
      favorites: ["alpha-q1", 3],
    }),
  );
  assert.deepEqual(progress.answers, {});
  assert.deepEqual(progress.notes, {
    "alpha-arg": { text: "保留", updatedAt: 1 },
  });
  assert.deepEqual(progress.favorites, ["alpha-q1"]);
});

test("v3：durationMs 只保留 (0, 30min]，坏值丢弃", () => {
  const progress = parseProgress(
    JSON.stringify({
      schemaVersion: 3,
      attempts: {
        "alpha-q1": [
          { choice: "A", correct: false, at: 1, attempt: 1, durationMs: 42_000 },
          { choice: "B", correct: true, at: 2, attempt: 2, durationMs: 0 },
          { choice: "B", correct: true, at: 3, attempt: 3, durationMs: -5 },
          {
            choice: "B",
            correct: true,
            at: 4,
            attempt: 4,
            durationMs: 30 * 60 * 1000 + 1,
          },
          { choice: "B", correct: true, at: 5, attempt: 5, durationMs: "12" },
        ],
      },
    }),
  );
  const attempts = progress.attempts["alpha-q1"] ?? [];
  assert.equal(attempts[0]?.durationMs, 42_000);
  for (const attempt of attempts.slice(1)) {
    assert.equal(attempt.durationMs, undefined);
  }
});

test("v3：errorTags 只收白名单、去重；坏 updatedAt/空标签丢弃", () => {
  const progress = parseProgress(
    JSON.stringify({
      schemaVersion: 3,
      errorTags: {
        "alpha-q1": {
          tags: ["不会", "不会", "未知", "审题"],
          updatedAt: 10,
        },
        "alpha-q2": { tags: ["未知"], updatedAt: 11 },
        "alpha-q3": { tags: ["计算"], updatedAt: "later" },
        "alpha-arg": { tags: ["粗心"] },
      },
    }),
  );
  assert.deepEqual(progress.errorTags, {
    "alpha-q1": { tags: ["不会", "审题"], updatedAt: 10 },
  });
});

test("v3：attempts 保留第 1 条 + 最近 19 条，首答不丢", () => {
  const raw = Array.from({ length: 25 }, (_, index) => ({
    choice: "A",
    correct: index !== 0,
    at: 1000 + index,
    attempt: index + 1,
  }));
  const progress = parseProgress(
    JSON.stringify({ schemaVersion: 3, attempts: { "alpha-q1": raw } }),
  );
  const attempts = progress.attempts["alpha-q1"] ?? [];
  assert.equal(attempts.length, 20);
  assert.equal(attempts[0]?.attempt, 1);
  assert.equal(attempts[0]?.correct, false);
  assert.equal(attempts[1]?.attempt, 7);
  assert.equal(attempts[attempts.length - 1]?.attempt, 25);
});

test("重做：只清 answers/drafts，attempts 保留", () => {
  const answered = setAnswerInProgress(emptyProgress(), "alpha-q1", {
    choice: "A",
    correct: false,
    at: 1,
  });
  const drafted = setDraftInProgress(answered, "alpha-q2", {
    choice: "B",
    excludedKeys: ["C"],
  });
  assert.equal(drafted.drafts["alpha-q2"]?.choice, "B");

  const redone = clearAnswerInProgress(drafted, "alpha-q1");
  assert.equal(redone.answers["alpha-q1"], undefined);
  assert.equal(redone.attempts["alpha-q1"]?.length, 1);
  assert.equal(redone.drafts["alpha-q1"], undefined);

  const cleared = clearAnswersInProgress(redone, ["alpha-q2"]);
  assert.equal(cleared.answers["alpha-q2"], undefined);
  assert.equal(cleared.drafts["alpha-q2"], undefined);
  assert.equal(cleared.attempts["alpha-q1"]?.length, 1);
});

test("attempts：保留第 1 条 + 最近 19 条，序号继续递增", () => {
  let progress = emptyProgress();
  for (let index = 1; index <= 25; index += 1) {
    progress = setAnswerInProgress(progress, "alpha-q1", {
      choice: "A",
      correct: index % 2 === 1,
      at: index,
    });
  }
  const attempts = progress.attempts["alpha-q1"] ?? [];
  assert.equal(attempts.length, 20);
  assert.equal(attempts[0]?.attempt, 1);
  assert.equal(attempts[1]?.attempt, 7);
  assert.equal(attempts[attempts.length - 1]?.attempt, 25);
  assert.equal(latestAttempt(progress, "alpha-q1")?.correct, true);
});

test("draft：提交后清空；排除最后候选被阻止", () => {
  let progress = setDraftInProgress(emptyProgress(), "alpha-q1", {
    choice: "A",
    excludedKeys: ["B"],
  });
  assert.deepEqual(progress.drafts["alpha-q1"]?.excludedKeys, ["B"]);

  const blocked = toggleExcludedKey(["B"], "A", ["A", "B"]);
  assert.equal(blocked.blocked, true);
  assert.deepEqual(blocked.excludedKeys, ["B"]);

  progress = setAnswerInProgress(progress, "alpha-q1", {
    choice: "A",
    correct: true,
    at: 2,
  });
  assert.equal(progress.drafts["alpha-q1"], undefined);
});

test("step-drill 草稿 payload：保存、解析、提交后清空", () => {
  const payload = JSON.stringify({
    stepIndex: 1,
    answers: { s1: "A" },
    confirmed: false,
  });
  let progress = setDraftInProgress(
    emptyProgress(),
    "alpha-sd1",
    { choice: null, excludedKeys: [], payload },
    10,
  );
  assert.equal(progress.drafts["alpha-sd1"]?.payload, payload);

  const parsed = parseProgress(JSON.stringify(progress));
  assert.equal(parsed.drafts["alpha-sd1"]?.payload, payload);

  progress = setAnswerInProgress(progress, "alpha-sd1", {
    choice: "[]",
    correct: false,
    at: 11,
  });
  assert.equal(progress.drafts["alpha-sd1"], undefined);

  const empty = setDraftInProgress(emptyProgress(), "alpha-sd2", {
    choice: null,
    excludedKeys: [],
    payload: "",
  });
  assert.equal(empty.drafts["alpha-sd2"], undefined);
});

test("续学：有效 lastPageId 直达；失效回退默认页", () => {
  const progress = parseProgress(JSON.stringify(V1));
  const tutorial = CATALOG.tutorials[0]!;
  const valid = resolveContinuePage(tutorial, progress);
  assert.equal(valid?.pageId, "alpha-c1-p2");
  assert.equal(valid?.pageNumber, 2);
  assert.equal(valid?.fallback, false);

  const invalid = resolveContinuePage(
    tutorial,
    { ...progress, lastPageId: "deleted-page" },
  );
  assert.equal(invalid?.pageId, "alpha-c1-p1");
  assert.equal(invalid?.fallback, true);
});

test("续学：选择最近访问教程；无记录时第一套可用教程", () => {
  const alphaProgress = parseProgress(JSON.stringify(V1));
  alphaProgress.lastVisitedAt = 100;
  const betaProgress = emptyProgress();
  betaProgress.lastPageId = "beta-c1-p1";
  betaProgress.lastVisitedAt = 200;

  const target = selectContinueTarget(CATALOG, {
    alpha: alphaProgress,
    beta: betaProgress,
  });
  assert.equal(target?.tutorialKey, "beta");
  assert.equal(target?.pageId, "beta-c1-p1");
  assert.equal(target?.isContinue, true);

  const first = selectContinueTarget(CATALOG, {});
  assert.equal(first?.tutorialKey, "alpha");
  assert.equal(first?.isContinue, false);
});

test("统计：argument 块进入到期队列，但不进例题正确率分母", () => {
  let progress = setAnswerInProgress(emptyProgress(), "alpha-q1", {
    choice: "A",
    correct: false,
    at: NOW - 3000,
  });
  progress = setAnswerInProgress(progress, "alpha-arg", {
    choice: "[[a,premise]]",
    correct: true,
    at: NOW - 2000,
  });
  const stats = buildTutorialStats(CATALOG.tutorials[0]!, progress, NOW);
  assert.equal(stats.answeredExamples, 1);
  assert.equal(stats.firstAttemptCorrectExamples, 0);
  assert.equal(stats.firstAttemptSamples, 1);
  assert.equal(stats.firstAttemptAccuracy, 0);
  assert.equal(stats.latestCorrectExamples, 0);
  assert.equal(stats.recentAccuracy, 0);
  assert.equal(stats.accuracy, 0);
  // q1 错误立即到期；arg 正确 streak=1 → NOW+3d，未到期
  assert.equal(stats.reviewCount, 1);
  assert.equal(stats.scheduledReviewCount, 1);
  assert.equal(stats.latestWrongCount, 1);

  const onlyArgument = setAnswerInProgress(emptyProgress(), "alpha-arg", {
    choice: "[[a,premise]]",
    correct: false,
    at: NOW - 1000,
  });
  const argumentStats = buildTutorialStats(
    CATALOG.tutorials[0]!,
    onlyArgument,
    NOW,
  );
  assert.equal(argumentStats.answeredExamples, 0);
  assert.equal(argumentStats.firstAttemptAccuracy, null);
  assert.equal(argumentStats.accuracy, null);
  assert.equal(argumentStats.reviewCount, 1);
  assert.equal(argumentStats.scheduledReviewCount, 0);
});

test("统计：首答正确率与最近答对率分开；首答丢失时不计入 n", () => {
  let progress = emptyProgress();
  // q1 首答错、最近一次对
  progress = setAnswerInProgress(progress, "alpha-q1", {
    choice: "A",
    correct: false,
    at: NOW - 5000,
  });
  progress = setAnswerInProgress(progress, "alpha-q1", {
    choice: "B",
    correct: true,
    at: NOW - 4000,
  });
  // q2 首答对
  progress = setAnswerInProgress(progress, "alpha-q2", {
    choice: "C",
    correct: true,
    at: NOW - 3000,
  });
  let stats = buildTutorialStats(CATALOG.tutorials[0]!, progress, NOW);
  assert.equal(stats.answeredExamples, 2);
  assert.equal(stats.firstAttemptCorrectExamples, 1);
  assert.equal(stats.firstAttemptSamples, 2);
  assert.equal(stats.firstAttemptAccuracy, 0.5);
  assert.equal(stats.latestCorrectExamples, 2);
  assert.equal(stats.recentAccuracy, 1);

  // 模拟旧 v2 已被截断的块：attempt 序号从 7 开始，首答不可追溯
  progress.attempts["alpha-q3"] = [
    { choice: "A", correct: true, at: NOW - 2000, attempt: 7 },
  ];
  stats = buildTutorialStats(CATALOG.tutorials[0]!, progress, NOW);
  assert.equal(stats.answeredExamples, 3);
  assert.equal(stats.firstAttemptSamples, 2);
  assert.equal(stats.firstAttemptCorrectExamples, 1);
  assert.equal(stats.firstAttemptAccuracy, 0.5);
});

test("统计：孤儿 page 不计入 readPages", () => {
  const progress = emptyProgress();
  progress.pages["alpha-c1-p1"] = { readAt: NOW, percent: 100 };
  progress.pages["deleted-page"] = { readAt: NOW, percent: 100 };
  const stats = buildTutorialStats(CATALOG.tutorials[0]!, progress, NOW);
  assert.equal(stats.readPages, 1);
  assert.equal(stats.orphanReadPages, 1);
});

test("调度：无 attempts→null；错误立即到期；正确 3/7/14 天", () => {
  assert.equal(reviewDueAt([]), null);
  assert.equal(
    reviewDueAt([{ choice: "A", correct: false, at: NOW, attempt: 1 }]),
    NOW,
  );
  assert.equal(
    reviewDueAt([{ choice: "A", correct: true, at: NOW, attempt: 1 }]),
    NOW + 3 * DAY_MS,
  );
  assert.equal(
    reviewDueAt([
      { choice: "A", correct: true, at: NOW - DAY_MS, attempt: 1 },
      { choice: "A", correct: true, at: NOW, attempt: 2 },
    ]),
    NOW + 7 * DAY_MS,
  );
  assert.equal(
    reviewDueAt([
      { choice: "A", correct: true, at: NOW - 2 * DAY_MS, attempt: 1 },
      { choice: "A", correct: true, at: NOW - DAY_MS, attempt: 2 },
      { choice: "A", correct: true, at: NOW, attempt: 3 },
    ]),
    NOW + 14 * DAY_MS,
  );
  assert.equal(
    reviewDueAt([
      { choice: "A", correct: false, at: NOW - 3 * DAY_MS, attempt: 1 },
      { choice: "A", correct: true, at: NOW, attempt: 2 },
    ]),
    NOW + 3 * DAY_MS,
  );
});

test("调度：isReviewDue 边界 = dueAt ≤ now", () => {
  assert.equal(isReviewDue(null, NOW), false);
  assert.equal(isReviewDue(NOW + 1, NOW), false);
  assert.equal(isReviewDue(NOW, NOW), true);
  assert.equal(isReviewDue(NOW - 1, NOW), true);
  assert.equal(isReviewDue(Number.NaN, NOW), false);
});

test("错因：写入选白名单/去重；空标签清空；不影响 attempts 与正确率", () => {
  let progress = setAnswerInProgress(emptyProgress(), "alpha-q1", {
    choice: "A",
    correct: false,
    at: NOW - 1000,
  });
  progress = setErrorTagsInProgress(
    progress,
    "alpha-q1",
    ["不会", "不会", "审题"],
    NOW,
  );
  assert.deepEqual(progress.errorTags["alpha-q1"], {
    tags: ["不会", "审题"],
    updatedAt: NOW,
  });
  const stats = buildTutorialStats(CATALOG.tutorials[0]!, progress, NOW);
  assert.equal(stats.answeredExamples, 1);
  assert.equal(stats.firstAttemptAccuracy, 0);
  assert.equal(progress.attempts["alpha-q1"]?.length, 1);
  assert.equal(progress.answers["alpha-q1"]?.correct, false);

  const cleared = clearErrorTagsInProgress(progress, "alpha-q1");
  assert.equal(cleared.errorTags["alpha-q1"], undefined);

  const emptied = setErrorTagsInProgress(progress, "alpha-q1", [], NOW);
  assert.equal(emptied.errorTags["alpha-q1"], undefined);
});

test("到期文案：Asia/Shanghai 今天/逾期/下次", () => {
  assert.equal(formatReviewDueLabel(NOW, NOW), "到期：今天");
  assert.equal(
    formatReviewDueLabel(NOW - 2 * DAY_MS, NOW),
    "到期：已逾期 2 天",
  );
  assert.equal(formatReviewScheduledLabel(NOW + 3 * DAY_MS, NOW), "下次：3 天后");
});

test("本页状态：已答/待答/最近答错/下一未答", () => {
  let progress = setAnswerInProgress(emptyProgress(), "alpha-q1", {
    choice: "A",
    correct: false,
    at: 1,
  });
  progress = setAnswerInProgress(progress, "alpha-arg", {
    choice: "x",
    correct: true,
    at: 2,
  });
  const summary = summarizePageLearning(
    CATALOG.tutorials[0]!.pages[0]!.blocks,
    progress,
  );
  assert.equal(summary.total, 3);
  assert.equal(summary.answered, 2);
  assert.equal(summary.pending, 1);
  assert.equal(summary.wrong, 1);
  assert.equal(summary.nextBlockId, "alpha-q2");
});

test("复习：待复习/已排期/收藏/笔记/书签深链与 orphan", () => {
  const progress = parseProgress(JSON.stringify(V1));
  progress.attempts["alpha-q1"] = [
    { choice: "A", correct: false, at: NOW - 3000, attempt: 1 },
  ];
  progress.attempts["alpha-q2"] = [
    { choice: "B", correct: true, at: NOW - 2000, attempt: 1 },
  ];
  progress.attempts["deleted-q"] = [
    { choice: "A", correct: false, at: NOW - 1000, attempt: 1 },
  ];
  const review = buildReviewCollection(CATALOG, { alpha: progress }, NOW);
  assert.equal(review.due.length, 1);
  assert.equal(review.pending.length, 1);
  assert.equal(review.pending, review.due);
  assert.equal(
    review.pending[0]?.href,
    "/tutorials/alpha/alpha-c1-p1#tutorial-block-alpha-q1",
  );
  assert.equal(review.pending[0]?.dueAt, NOW - 3000);
  assert.deepEqual(review.pending[0]?.errorTags, []);
  assert.equal(review.scheduled.length, 1);
  assert.equal(review.scheduled[0]?.blockId, "alpha-q2");
  assert.equal(review.scheduled[0]?.dueAt, NOW - 2000 + 3 * DAY_MS);
  assert.equal(review.favorites.length, 1);
  assert.equal(review.notes.length, 1);
  assert.equal(review.bookmarks.length, 1);
  assert.equal(review.orphan.length, 1);
  assert.equal(review.orphan[0]?.orphanId, "deleted-q");
  assert.equal(review.orphan[0]?.href, null);
  assert.equal(review.totalDue, 2);
  assert.equal(review.totalScheduled, 1);
  assert.equal(review.totalPending, 2);
});

test("复习：错因随条目带出，且不改变到期判断", () => {
  let progress = setAnswerInProgress(emptyProgress(), "alpha-q1", {
    choice: "A",
    correct: false,
    at: NOW - 1000,
  });
  const before = buildReviewCollection(CATALOG, { alpha: progress }, NOW);
  progress = setErrorTagsInProgress(progress, "alpha-q1", ["计算"], NOW);
  const after = buildReviewCollection(CATALOG, { alpha: progress }, NOW);
  assert.deepEqual(after.pending[0]?.errorTags, ["计算"]);
  assert.equal(after.pending[0]?.dueAt, before.pending[0]?.dueAt);
  assert.equal(after.totalDue, before.totalDue);
});

test("复习：已超期的正确题进入待复习；未来到期进入已排期", () => {
  let progress = setAnswerInProgress(emptyProgress(), "alpha-q1", {
    choice: "A",
    correct: true,
    at: NOW - 4 * DAY_MS,
  });
  let review = buildReviewCollection(CATALOG, { alpha: progress }, NOW);
  assert.equal(review.due.length, 1);
  assert.equal(review.scheduled.length, 0);

  progress = setAnswerInProgress(progress, "alpha-q1", {
    choice: "A",
    correct: true,
    at: NOW,
  });
  review = buildReviewCollection(CATALOG, { alpha: progress }, NOW);
  assert.equal(review.due.length, 0);
  assert.equal(review.scheduled.length, 1);
  assert.equal(review.scheduled[0]?.dueAt, NOW + 7 * DAY_MS);
});

test("申论教程（moduleName=null）不走 due/scheduled，只看最近答错", () => {
  const shenlunCatalog: TutorialLearningCatalog = {
    tutorials: [
      {
        ...CATALOG.tutorials[0]!,
        tutorialKey: "shenlun-method",
        moduleName: null,
      },
    ],
  };
  let progress = setAnswerInProgress(emptyProgress(), "alpha-q1", {
    choice: "A",
    correct: true,
    at: NOW - 10 * DAY_MS,
  });
  let stats = buildTutorialStats(
    shenlunCatalog.tutorials[0]!,
    progress,
    NOW,
  );
  let review = buildReviewCollection(
    shenlunCatalog,
    { "shenlun-method": progress },
    NOW,
  );
  assert.equal(stats.reviewCount, 0);
  assert.equal(stats.scheduledReviewCount, 0);
  assert.equal(review.due.length, 0);
  assert.equal(review.scheduled.length, 0);

  progress = setAnswerInProgress(progress, "alpha-q1", {
    choice: "B",
    correct: false,
    at: NOW - 1000,
  });
  stats = buildTutorialStats(shenlunCatalog.tutorials[0]!, progress, NOW);
  review = buildReviewCollection(
    shenlunCatalog,
    { "shenlun-method": progress },
    NOW,
  );
  assert.equal(stats.reviewCount, 1);
  assert.equal(stats.scheduledReviewCount, 0);
  assert.equal(review.due.length, 1);
  assert.equal(review.due[0]?.dueAt, null);
  assert.equal(review.scheduled.length, 0);
});

test("formatTutorialTime：无时间不伪造", async () => {
  const { formatTutorialTime } = await import("./tutorial-learning.ts");
  assert.equal(formatTutorialTime(null), "—");
  assert.equal(formatTutorialTime(0), "—");
  assert.notEqual(formatTutorialTime(1_700_000_000_000), "—");
});

test("计时：durationMs 写入 attempts，answers 不带；坏值丢弃", () => {
  let progress = setAnswerInProgress(emptyProgress(), "alpha-q1", {
    choice: "A",
    correct: true,
    at: 1,
    durationMs: 42_500,
  });
  const attempt = progress.attempts["alpha-q1"]?.[0];
  assert.equal(attempt?.durationMs, 42_500);
  assert.deepEqual(progress.answers["alpha-q1"], {
    choice: "A",
    correct: true,
    at: 1,
  });
  assert.equal("durationMs" in (progress.answers["alpha-q1"] ?? {}), false);

  progress = setAnswerInProgress(progress, "alpha-q1", {
    choice: "B",
    correct: false,
    at: 2,
    durationMs: 0,
  });
  assert.equal(progress.attempts["alpha-q1"]?.[1]?.durationMs, undefined);

  progress = setAnswerInProgress(progress, "alpha-q1", {
    choice: "B",
    correct: false,
    at: 3,
    durationMs: 30 * 60 * 1000 + 1,
  });
  assert.equal(progress.attempts["alpha-q1"]?.[2]?.durationMs, undefined);
});

test("首答标记：attempt 序号 > 1 时 parseProgress 记 firstAttemptUntraceable", () => {
  const progress = parseProgress(
    JSON.stringify({
      schemaVersion: 3,
      attempts: {
        "alpha-q1": [
          { choice: "A", correct: true, at: 10, attempt: 7 },
          { choice: "A", correct: true, at: 11, attempt: 8 },
        ],
        "alpha-q2": [
          { choice: "B", correct: true, at: 12, attempt: 1 },
        ],
      },
    }),
  );
  assert.deepEqual(progress.firstAttemptUntraceable, { "alpha-q1": true });

  const stats = buildTutorialStats(CATALOG.tutorials[0]!, progress, NOW);
  assert.equal(stats.answeredExamples, 2);
  assert.equal(stats.firstAttemptSamples, 1);
  assert.equal(stats.firstAttemptCorrectExamples, 1);
  assert.equal(stats.firstAttemptAccuracy, 1);
});

test("首答标记：显式标记即使 attempt=1 也排除出首答 n", () => {
  const progress = parseProgress(
    JSON.stringify({
      schemaVersion: 3,
      attempts: {
        "alpha-q1": [{ choice: "A", correct: true, at: 10, attempt: 1 }],
      },
      firstAttemptUntraceable: { "alpha-q1": true, "alpha-q2": false },
    }),
  );
  assert.deepEqual(progress.firstAttemptUntraceable, { "alpha-q1": true });
  const stats = buildTutorialStats(CATALOG.tutorials[0]!, progress, NOW);
  assert.equal(stats.firstAttemptSamples, 0);
  assert.equal(stats.firstAttemptAccuracy, null);
});

test("本页状态：example 口径与累计用时", () => {
  let progress = setAnswerInProgress(emptyProgress(), "alpha-q1", {
    choice: "A",
    correct: false,
    at: 1,
    durationMs: 12_000,
  });
  progress = setAnswerInProgress(progress, "alpha-q1", {
    choice: "B",
    correct: true,
    at: 2,
    durationMs: 30_000,
  });
  progress = setAnswerInProgress(progress, "alpha-arg", {
    choice: "x",
    correct: true,
    at: 3,
  });
  const summary = summarizePageLearning(
    CATALOG.tutorials[0]!.pages[0]!.blocks,
    progress,
  );
  // 互动口径保持不变：q1 + arg
  assert.equal(summary.total, 3);
  assert.equal(summary.answered, 2);
  // example 口径：只有 q1；错误按当前 answers，不按最近 attempt
  assert.equal(summary.exampleTotal, 2);
  assert.equal(summary.exampleAnswered, 1);
  assert.equal(summary.exampleWrong, 0);
  assert.equal(summary.timedAttempts, 2);
  assert.equal(summary.totalDurationMs, 42_000);
});

test("答题卡：只列 example；当前 answers 决定状态；收藏独立标记", () => {
  let progress = setAnswerInProgress(emptyProgress(), "alpha-q1", {
    choice: "A",
    correct: false,
    at: 1,
  });
  progress = setAnswerInProgress(progress, "alpha-q2", {
    choice: "B",
    correct: true,
    at: 2,
  });
  progress = setAnswerInProgress(progress, "alpha-arg", {
    choice: "x",
    correct: true,
    at: 3,
  });
  progress = {
    ...progress,
    favorites: ["alpha-q2"],
  };
  const summary = summarizePageQuestions(
    CATALOG.tutorials[0]!.pages[0]!.blocks,
    progress,
  );
  assert.equal(summary.total, 2);
  assert.equal(summary.answered, 2);
  assert.equal(summary.wrong, 1);
  assert.equal(summary.unanswered, 0);
  assert.deepEqual(
    summary.items.map((item) => [item.blockId, item.status, item.favorite]),
    [
      ["alpha-q1", "wrong", false],
      ["alpha-q2", "correct", true],
    ],
  );
  assert.equal(summary.interactionTotal, 1);
  assert.equal(summary.interactionAnswered, 1);
  assert.equal(summary.interactionWrong, 0);
  assert.deepEqual(
    summary.interactions.map((item) => [
      item.blockId,
      item.status,
      item.label,
      item.ordinal,
    ]),
    [["alpha-arg", "correct", "结构", 1]],
  );

  // 重做 q1 后回到未做；q2 不受影响
  const redone = clearAnswerInProgress(progress, "alpha-q1");
  const afterRedo = summarizePageQuestions(
    CATALOG.tutorials[0]!.pages[0]!.blocks,
    redone,
  );
  assert.equal(afterRedo.wrong, 0);
  assert.equal(afterRedo.unanswered, 1);
  assert.equal(afterRedo.items[0]?.status, "unanswered");
});

test("复习中心错因筛选：all 原样，标签精确匹配", () => {
  const items: Array<{ id: string; errorTags: TutorialErrorTag[] }> = [
    { id: "a", errorTags: ["计算"] },
    { id: "b", errorTags: ["审题", "计算"] },
    { id: "c", errorTags: [] },
  ];
  assert.deepEqual(
    filterReviewItemsByErrorTag(items, "all").map((item) => item.id),
    ["a", "b", "c"],
  );
  assert.deepEqual(
    filterReviewItemsByErrorTag(items, "计算").map((item) => item.id),
    ["a", "b"],
  );
  assert.deepEqual(filterReviewItemsByErrorTag(items, "粗心"), []);
});

test("用时文案：秒/分/无值", () => {
  assert.equal(formatDurationMs(null), "—");
  assert.equal(formatDurationMs(0), "—");
  assert.equal(formatDurationMs(500), "1 秒");
  assert.equal(formatDurationMs(42_000), "42 秒");
  assert.equal(formatDurationMs(372_000), "6 分 12 秒");
  assert.equal(formatDurationMs(360_000), "6 分");
});
