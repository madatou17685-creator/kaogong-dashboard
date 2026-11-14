import test from "node:test";
import assert from "node:assert/strict";
import {
  buildTutorialStats,
  emptyProgress,
  parseProgress,
  setAnswerInProgress,
  type TutorialLearningCatalog,
  type TutorialProgress,
} from "./tutorial-learning.ts";
import {
  buildTutorialImportPlan,
  mergeTutorialProgress,
  parseTutorialProgressEnvelope,
} from "./tutorial-progress-import.ts";

const NOW = 1_700_000_000_000;

const CATALOG: TutorialLearningCatalog = {
  tutorials: [
    {
      tutorialKey: "alpha",
      title: "教程 A",
      subtitle: null,
      basePath: "/tutorials/alpha",
      defaultPageId: "alpha-p1",
      totalPages: 1,
      importedPages: 1,
      exampleCount: 1,
      pdfPageCount: 0,
      fetchedAt: null,
      buildCommand: "npm run tutorial:build -- --tutorial alpha --all",
      available: true,
      pages: [
        {
          pageId: "alpha-p1",
          title: "第一页",
          pageNumber: 1,
          chapterTitle: null,
          groupTitle: null,
          blocks: [{ id: "alpha-q1", type: "example-reveal", title: "题 1" }],
        },
      ],
    },
  ],
};

const TUTORIALS = [{ key: "alpha", title: "教程 A" }];

function envelope(tutorials: Record<string, unknown>) {
  return { schemaVersion: 1, exportedAt: "2026-11-14T00:00:00.000Z", tutorials };
}

test("信封：合法 JSON 且 schemaVersion 1", () => {
  const parsed = parseTutorialProgressEnvelope(
    JSON.stringify(envelope({ alpha: { schemaVersion: 3 } })),
  );
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.envelope.schemaVersion, 1);
    assert.deepEqual(Object.keys(parsed.envelope.tutorials), ["alpha"]);
  }
});

test("信封：坏 JSON / 非对象 / 版本不对 / tutorials 缺失 / 条目非对象都失败", () => {
  const cases: Array<[string, string]> = [
    ["{bad", "文件不是合法 JSON"],
    [JSON.stringify([]), "导入信封不是对象"],
    [JSON.stringify({ schemaVersion: 2, tutorials: {} }), "导入信封 schemaVersion 不是 1"],
    [JSON.stringify({ schemaVersion: 1 }), "导入信封缺少 tutorials 对象"],
    [
      JSON.stringify(envelope({ alpha: "oops" })),
      "tutorials.alpha 不是对象",
    ],
  ];
  for (const [raw, message] of cases) {
    const parsed = parseTutorialProgressEnvelope(raw);
    assert.equal(parsed.ok, false, raw);
    if (!parsed.ok) assert.equal(parsed.error, message);
  }
});

test("合并：时间戳较新者胜、相同取本地，集合取并集", () => {
  const local: TutorialProgress = {
    ...emptyProgress(),
    lastPageId: "alpha-p1",
    lastVisitedAt: 100,
    pages: { "alpha-p1": { readAt: 100, percent: 100 } },
    answers: { "alpha-q1": { choice: "A", correct: false, at: 100 } },
    drafts: { "alpha-q1": { choice: "A", excludedKeys: ["B"], updatedAt: 100 } },
    bookmarks: ["alpha-p1"],
    favorites: ["alpha-q1"],
    notes: { "alpha-q1": { text: "本地", updatedAt: 100 } },
    annotations: {
      "alpha-q1": { strokes: [], updatedAt: 100 },
    },
    errorTags: { "alpha-q1": { tags: ["不会"], updatedAt: 100 } },
  };
  const imported: TutorialProgress = {
    ...emptyProgress(),
    lastPageId: "alpha-p1",
    lastVisitedAt: 200,
    pages: { "alpha-p1": { readAt: 50, percent: 50 } },
    answers: { "alpha-q1": { choice: "B", correct: true, at: 200 } },
    drafts: { "alpha-q1": { choice: "B", excludedKeys: [], updatedAt: 50 } },
    bookmarks: ["other-page"],
    favorites: ["alpha-q2"],
    notes: { "alpha-q1": { text: "导入", updatedAt: 50 } },
    annotations: { "alpha-q2": { strokes: [], updatedAt: 200 } },
    errorTags: { "alpha-q1": { tags: ["计算"], updatedAt: 200 } },
  };

  const merged = mergeTutorialProgress(local, imported);
  // 导入 lastVisitedAt 更新 → 取导入的 lastPageId
  assert.equal(merged.lastPageId, "alpha-p1");
  assert.equal(merged.lastVisitedAt, 200);
  // 本地 readAt 更新 → 保留本地
  assert.equal(merged.pages["alpha-p1"]?.readAt, 100);
  // 导入 answer 更新
  assert.equal(merged.answers["alpha-q1"]?.choice, "B");
  // 本地 draft 更新
  assert.equal(merged.drafts["alpha-q1"]?.excludedKeys[0], "B");
  // 并集
  assert.deepEqual(merged.bookmarks, ["alpha-p1", "other-page"]);
  assert.deepEqual(merged.favorites, ["alpha-q1", "alpha-q2"]);
  // 本地 note 更新，导入 annotation/errorTag 更新
  assert.equal(merged.notes["alpha-q1"]?.text, "本地");
  assert.equal(merged.annotations["alpha-q2"]?.updatedAt, 200);
  assert.deepEqual(merged.errorTags["alpha-q1"]?.tags, ["计算"]);
});

test("合并：attempts 按 at 去重、升序、保留第 1 条 + 最近 19 条并重编号", () => {
  const localAttempts = Array.from({ length: 20 }, (_, index) => ({
    choice: "A",
    correct: index % 2 === 0,
    at: index + 1,
    attempt: index + 1,
    ...(index === 0 ? { durationMs: 12_000 } : {}),
  }));
  const importedAttempts = Array.from({ length: 10 }, (_, index) => ({
    choice: "B",
    correct: true,
    at: index + 21,
    attempt: index + 1,
    durationMs: 5_000,
  }));
  const merged = mergeTutorialProgress(
    parseProgress(
      JSON.stringify({ schemaVersion: 3, attempts: { "alpha-q1": localAttempts } }),
    ),
    parseProgress(
      JSON.stringify({
        schemaVersion: 3,
        attempts: { "alpha-q1": importedAttempts },
      }),
    ),
  );
  const attempts = merged.attempts["alpha-q1"] ?? [];
  assert.equal(attempts.length, 20);
  // 保留最早一条（at=1，带 duration）与最近 19 条（at=12..30）
  assert.equal(attempts[0]?.at, 1);
  assert.equal(attempts[0]?.attempt, 1);
  assert.equal(attempts[0]?.durationMs, 12_000);
  assert.equal(attempts[1]?.at, 12);
  assert.equal(attempts[attempts.length - 1]?.at, 30);
  // 重编号 1..n
  assert.deepEqual(
    attempts.map((attempt) => attempt.attempt),
    Array.from({ length: 20 }, (_, index) => index + 1),
  );
  // at=21 之后来自导入
  assert.equal(attempts.find((attempt) => attempt.at === 21)?.choice, "B");
});

test("合并：任一侧首答已被截断 → 保留标记，重编号后仍不计入首答 n", () => {
  const local = parseProgress(
    JSON.stringify({
      schemaVersion: 3,
      attempts: {
        "alpha-q1": [{ choice: "A", correct: true, at: 10, attempt: 7 }],
      },
    }),
  );
  assert.deepEqual(local.firstAttemptUntraceable, { "alpha-q1": true });
  const imported = parseProgress(
    JSON.stringify({
      schemaVersion: 3,
      attempts: {
        "alpha-q1": [{ choice: "B", correct: false, at: 20, attempt: 1 }],
      },
    }),
  );
  const merged = mergeTutorialProgress(local, imported);
  assert.equal(merged.attempts["alpha-q1"]?.[0]?.attempt, 1);
  assert.deepEqual(merged.firstAttemptUntraceable, { "alpha-q1": true });

  const stats = buildTutorialStats(CATALOG.tutorials[0]!, merged, NOW);
  assert.equal(stats.answeredExamples, 1);
  assert.equal(stats.firstAttemptSamples, 0);
  assert.equal(stats.firstAttemptAccuracy, null);
});

test("preview：已知教程计数/冲突、未知 key 列出、shenlun 不应用", () => {
  let local = setAnswerInProgress(emptyProgress(), "alpha-q1", {
    choice: "A",
    correct: false,
    at: 100,
  });
  local = {
    ...local,
    pages: { "alpha-p1": { readAt: 100, percent: 100 } },
    notes: { "alpha-q1": { text: "本地", updatedAt: 100 } },
    favorites: ["alpha-q1"],
  };
  const plan = buildTutorialImportPlan({
    currentByKey: { alpha: local },
    envelope: {
      schemaVersion: 1,
      exportedAt: "2026-11-14T00:00:00.000Z",
      tutorials: {
        alpha: {
          schemaVersion: 3,
          pages: { "alpha-p1": { readAt: 200, percent: 100 } },
          answers: { "alpha-q1": { choice: "B", correct: true, at: 200 } },
          attempts: { "alpha-q1": [{ choice: "B", correct: true, at: 200, attempt: 1 }] },
          notes: { "alpha-q1": { text: "导入", updatedAt: 200 } },
          favorites: ["alpha-q2"],
        },
        unknown: { schemaVersion: 3 },
      },
    },
    tutorials: TUTORIALS,
  });

  assert.deepEqual(plan.unknownKeys, ["unknown"]);
  assert.deepEqual(Object.keys(plan.merged), ["alpha"]);
  assert.equal(plan.previews.length, 1);
  const preview = plan.previews[0]!;
  assert.equal(preview.localPages, 1);
  assert.equal(preview.importedPages, 1);
  assert.equal(preview.localAnswers, 1);
  assert.equal(preview.importedAnswers, 1);
  assert.equal(preview.localAttempts, 1);
  assert.equal(preview.importedAttempts, 1);
  assert.equal(preview.localNotes, 1);
  assert.equal(preview.importedNotes, 1);
  assert.equal(preview.importedNewer, 4);
  assert.equal(preview.localNewer, 0);
  assert.equal(preview.localOnly, 0);
  assert.equal(preview.importedOnly, 0);

  assert.equal(plan.merged.alpha?.pages["alpha-p1"]?.readAt, 200);
  assert.equal(plan.merged.alpha?.answers["alpha-q1"]?.choice, "B");
  assert.deepEqual(plan.merged.alpha?.favorites, ["alpha-q1", "alpha-q2"]);
});

test("preview：导入文件缺某教程时不为它生成合并结果", () => {
  const plan = buildTutorialImportPlan({
    currentByKey: { alpha: emptyProgress() },
    envelope: {
      schemaVersion: 1,
      exportedAt: null,
      tutorials: { other: { schemaVersion: 3 } },
    },
    tutorials: TUTORIALS,
  });
  assert.deepEqual(plan.previews, []);
  assert.deepEqual(plan.merged, {});
  assert.deepEqual(plan.unknownKeys, ["other"]);
});
