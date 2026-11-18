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
  DRILL_TUTORIAL_KEYS,
  emptyDrillProgress,
  parseDrillProgress,
  type DrillAttempt,
  type DrillProgress,
  type DrillRun,
} from "./tutorial-drill.ts";
import { buildTutorialProgressExport } from "./tutorial-progress-export.ts";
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
    [JSON.stringify({ schemaVersion: 3, tutorials: {} }), "导入信封 schemaVersion 不是 1/2"],
    [JSON.stringify({ schemaVersion: 1 }), "导入信封缺少 tutorials 对象"],
    [
      JSON.stringify(envelope({ alpha: "oops" })),
      "tutorials.alpha 不是对象",
    ],
    // v2 的 drills 条目不是对象也要拦
    [
      JSON.stringify({
        schemaVersion: 2,
        exportedAt: null,
        tutorials: {},
        drills: { tuxing: "oops" },
      }),
      "drills.tuxing 不是对象",
    ],
  ];
  for (const [raw, message] of cases) {
    const parsed = parseTutorialProgressEnvelope(raw);
    assert.equal(parsed.ok, false, raw);
    if (!parsed.ok) assert.equal(parsed.error, message);
  }
});

test("信封：v2 含 drills 合法；v1 无 drills 兼容为空（M61.3）", () => {
  const v2 = parseTutorialProgressEnvelope(
    JSON.stringify({
      schemaVersion: 2,
      exportedAt: "2026-11-18T00:00:00.000Z",
      tutorials: { alpha: { schemaVersion: 3 } },
      drills: { tuxing: { schemaVersion: 1, attempts: [], runs: [] } },
    }),
  );
  assert.equal(v2.ok, true);
  if (v2.ok) {
    assert.equal(v2.envelope.schemaVersion, 2);
    assert.deepEqual(Object.keys(v2.envelope.drills ?? {}), ["tuxing"]);
  }
  const v1 = parseTutorialProgressEnvelope(
    JSON.stringify(envelope({ alpha: { schemaVersion: 3 } })),
  );
  assert.equal(v1.ok, true);
  if (v1.ok) {
    assert.equal(v1.envelope.schemaVersion, 1);
    assert.equal(v1.envelope.drills, undefined);
  }
});

function drillAttempt(at: number): DrillAttempt {
  return { itemId: "tuxing-c1-p3-q01", kind: "timed", chapter: 1, correct: true, at };
}

function drillRun(id: string, at: number): DrillRun {
  return {
    id,
    kind: "timed",
    chapter: 1,
    size: 10,
    correct: 8,
    durationMs: 60_000,
    at,
  };
}

function drillProgress(attempts: DrillAttempt[], runs: DrillRun[]): DrillProgress {
  return parseDrillProgress(
    JSON.stringify({ schemaVersion: 1, attempts, runs }),
  );
}

test("drills：预览计数、未知 key 列出、合并走 mergeDrillProgress（M61.3）", () => {
  const plan = buildTutorialImportPlan({
    currentByKey: { alpha: emptyProgress() },
    currentDrillByKey: {
      tuxing: drillProgress([drillAttempt(100)], [drillRun("r1", 100)]),
    },
    envelope: {
      schemaVersion: 2,
      exportedAt: null,
      tutorials: { alpha: { schemaVersion: 3 } },
      drills: {
        tuxing: drillProgress([drillAttempt(100), drillAttempt(200)], [
          drillRun("r1", 100),
        ]),
        unknown: { schemaVersion: 1 },
      },
    },
    tutorials: TUTORIALS,
  });

  assert.deepEqual(plan.unknownDrillKeys, ["unknown"]);
  assert.equal(plan.drillPreviews.length, 1);
  const preview = plan.drillPreviews[0]!;
  assert.equal(preview.tutorialKey, "tuxing");
  assert.equal(preview.localAttempts, 1);
  assert.equal(preview.importedAttempts, 2);
  assert.equal(preview.localRuns, 1);
  assert.equal(preview.importedRuns, 1);
  assert.deepEqual(Object.keys(plan.mergedDrills), ["tuxing"]);
  // at=100 去重（保本地）、at=200 并入
  assert.equal(plan.mergedDrills.tuxing?.attempts.length, 2);
  assert.equal(plan.mergedDrills.tuxing?.attempts[1]?.at, 200);
});

test("drills：v1 旧文件不产生任何训练场合并结果", () => {
  const plan = buildTutorialImportPlan({
    currentByKey: { alpha: emptyProgress() },
    envelope: {
      schemaVersion: 1,
      exportedAt: null,
      tutorials: { alpha: { schemaVersion: 3 } },
    },
    tutorials: TUTORIALS,
  });
  assert.deepEqual(plan.drillPreviews, []);
  assert.deepEqual(plan.mergedDrills, {});
  assert.deepEqual(plan.unknownDrillKeys, []);
});

test("往返：导出信封 → 解析 → 合并计划，训练场记录不丢失（M61.3）", () => {
  const drills = {
    tuxing: drillProgress(
      Array.from({ length: 30 }, (_, index) => drillAttempt(index + 1)),
      [drillRun("r1", 50), drillRun("r2", 60)],
    ),
  };
  const exported = buildTutorialProgressExport({
    tutorials: { alpha: { schemaVersion: 3 } },
    drills,
    shenlun: null,
    exportedAt: "2026-11-18T00:00:00.000Z",
  });
  assert.equal(exported.schemaVersion, 2);

  const parsed = parseTutorialProgressEnvelope(JSON.stringify(exported));
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.envelope.schemaVersion, 2);

  const plan = buildTutorialImportPlan({
    currentByKey: { alpha: emptyProgress() },
    currentDrillByKey: { tuxing: emptyDrillProgress() },
    envelope: parsed.envelope,
    tutorials: TUTORIALS,
  });
  assert.equal(plan.drillPreviews[0]?.importedAttempts, 30);
  assert.equal(plan.drillPreviews[0]?.importedRuns, 2);
  // 合并结果再序列化 → parseDrillProgress 往返仍完整
  const revived = parseDrillProgress(
    JSON.stringify(plan.mergedDrills.tuxing),
  );
  assert.equal(revived.attempts.length, 30);
  assert.equal(revived.runs.length, 2);
});

test("DRILL_TUTORIAL_KEYS 与训练场路由口径一致（tuxing + shuliang）", () => {
  assert.deepEqual([...DRILL_TUTORIAL_KEYS], ["tuxing", "shuliang"]);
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
