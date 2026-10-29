import test from "node:test";
import assert from "node:assert/strict";
import {
  buildReviewCollection,
  buildTutorialStats,
  clearAnswerInProgress,
  clearAnswersInProgress,
  emptyProgress,
  latestAttempt,
  parseProgress,
  resolveContinuePage,
  selectContinueTarget,
  setAnswerInProgress,
  setDraftInProgress,
  summarizePageLearning,
  toggleExcludedKey,
  type TutorialLearningCatalog,
} from "./tutorial-learning.ts";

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

test("迁移：空数据返回 v2 空态", () => {
  const progress = parseProgress(null);
  assert.equal(progress.schemaVersion, 2);
  assert.equal(progress.lastPageId, null);
  assert.equal(progress.lastVisitedAt, null);
  assert.deepEqual(progress.attempts, {});
  assert.deepEqual(progress.drafts, {});
});

test("迁移：完整 v1 数据保留所有已知字段", () => {
  const progress = parseProgress(JSON.stringify(V1));
  assert.equal(progress.schemaVersion, 2);
  assert.equal(progress.lastPageId, "alpha-c1-p2");
  assert.deepEqual(progress.pages, V1.pages);
  assert.deepEqual(progress.answers, V1.answers);
  assert.deepEqual(progress.bookmarks, V1.bookmarks);
  assert.deepEqual(progress.favorites, V1.favorites);
  assert.deepEqual(progress.notes, V1.notes);
  assert.deepEqual(progress.annotations, V1.annotations);
  assert.equal(progress.drafts ? Object.keys(progress.drafts).length : -1, 0);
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

test("迁移：已 v2 不重复补 attempts", () => {
  const progress = parseProgress(
    JSON.stringify({
      schemaVersion: 2,
      lastPageId: null,
      answers: {
        "alpha-q1": { choice: "A", correct: false, at: 10 },
      },
      attempts: {},
    }),
  );
  assert.deepEqual(progress.attempts, {});
});

test("迁移：坏 JSON 返回空态；坏字段不连带清空其他字段", () => {
  assert.equal(parseProgress("{bad").schemaVersion, 2);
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

test("attempts：同一 block 最多保留最近 20 条，序号继续递增", () => {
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
  assert.equal(attempts[0]?.attempt, 6);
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

test("统计：argument 块进入待复习，但不进例题正确率分母", () => {
  let progress = setAnswerInProgress(emptyProgress(), "alpha-q1", {
    choice: "A",
    correct: false,
    at: 1,
  });
  progress = setAnswerInProgress(progress, "alpha-arg", {
    choice: "[[a,premise]]",
    correct: true,
    at: 2,
  });
  const stats = buildTutorialStats(CATALOG.tutorials[0]!, progress);
  assert.equal(stats.answeredExamples, 1);
  assert.equal(stats.latestCorrectExamples, 0);
  assert.equal(stats.accuracy, 0);
  assert.equal(stats.reviewCount, 1);

  const onlyArgument = setAnswerInProgress(emptyProgress(), "alpha-arg", {
    choice: "[[a,premise]]",
    correct: false,
    at: 3,
  });
  const argumentStats = buildTutorialStats(
    CATALOG.tutorials[0]!,
    onlyArgument,
  );
  assert.equal(argumentStats.answeredExamples, 0);
  assert.equal(argumentStats.accuracy, null);
  assert.equal(argumentStats.reviewCount, 1);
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

test("复习：待复习/收藏/笔记/书签深链与 orphan", () => {
  const progress = parseProgress(JSON.stringify(V1));
  progress.attempts["deleted-q"] = [
    { choice: "A", correct: false, at: 9, attempt: 1 },
  ];
  const review = buildReviewCollection(CATALOG, { alpha: progress });
  assert.equal(review.pending.length, 1);
  assert.equal(
    review.pending[0]?.href,
    "/tutorials/alpha/alpha-c1-p1#tutorial-block-alpha-q1",
  );
  assert.equal(review.favorites.length, 1);
  assert.equal(review.notes.length, 1);
  assert.equal(review.bookmarks.length, 1);
  assert.equal(review.orphan.length, 1);
  assert.equal(review.orphan[0]?.orphanId, "deleted-q");
  assert.equal(review.orphan[0]?.href, null);
  assert.equal(review.totalPending, 2);
});

test("formatTutorialTime：无时间不伪造", async () => {
  const { formatTutorialTime } = await import("./tutorial-learning.ts");
  assert.equal(formatTutorialTime(null), "—");
  assert.equal(formatTutorialTime(0), "—");
  assert.notEqual(formatTutorialTime(1_700_000_000_000), "—");
});
