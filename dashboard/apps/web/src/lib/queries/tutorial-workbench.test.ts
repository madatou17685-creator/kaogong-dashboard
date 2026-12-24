import test from "node:test";
import assert from "node:assert/strict";
import {
  buildTodayPrescription,
  emptyCourseSummary,
  type CourseCardWorkbenchModel,
} from "./tutorial-workbench-core.ts";
import { countWrongQuestionSetsByPrefix } from "@kg/db";
import { selectPracticeQueueWithMeta } from "../practice-engine.ts";
import type { CourseManifestIR } from "@kg/tutorial/ir-types";

function fakeManifest(courseKey: string, title: string, lessonId: string): CourseManifestIR {
  return {
    irVersion: 1,
    generatedAt: "2026-11-23T00:00:00Z",
    courseKey,
    title,
    subtitle: null,
    moduleName: title,
    basePath: `/tutorials/${courseKey}`,
    sourceLabel: "测试",
    capabilities: {
      hasPdfSources: false,
      hasVisualOptions: false,
      supportsCalcEstimate: false,
      hasFiveOptionExt: false,
      externalDrillHref: null,
      externalDrillLabel: null,
    },
    lessons: [
      {
        lessonId,
        title: "第 1 讲",
        chapterTitle: "第一章",
        groupTitle: null,
        order: 1,
        keypoints: [],
        teachBlockCount: 2,
        questionCount: 4,
        practiceGroupCount: 1,
        sourcePageCount: 0,
      },
    ],
    totals: {
      lessons: 1,
      teachBlocks: 2,
      practiceQuestions: 4,
      realExamQuestions: 0,
      handoutDrillQuestions: 4,
      gmatExtQuestions: 0,
      fiveOptionQuestions: 0,
      sourcePages: 0,
      removedSourceCompare: 0,
      removedStepDrill: 0,
      removedDuplicateArgStructure: 0,
      removedDuplicateCalcInput: 0,
      convertedCalcInput: 0,
      restoredOptionNotes: 0,
      normalizedSourceLabels: 0,
      splitPagesCount: 0,
    },
  };
}

test("buildTodayPrescription: 统计到期复习数、选择最近续学课程，且弱项空时从最大缺口课程补全", () => {
  const shuliang: CourseCardWorkbenchModel = {
    manifest: fakeManifest("shuliang", "数量关系", "shuliang-c1-p1"),
    diagnostic: {
      path: "数量关系 > 数学运算",
      label: "报告·数学运算",
      n: 78,
      correct: 31,
      accuracyPct: 39.7,
      targetPct: 55,
      gapPt: 15.3,
    },
    moduleActiveWrong: 91,
    learning: {
      ...emptyCourseSummary("shuliang"),
      lastLessonId: "shuliang-c1-p1",
      lastVisitedAt: 1_700_000_000_000,
    },
    recommendedLessonId: "shuliang-c1-p1",
    recommendedHref: "/tutorials/shuliang/shuliang-c1-p1",
    firstLessonHref: "/tutorials/shuliang/shuliang-c1-p1",
    weakTarget: null,
  };

  const dingyi: CourseCardWorkbenchModel = {
    manifest: fakeManifest("dingyi", "定义判断", "dingyi-c1-p1"),
    diagnostic: {
      path: "判断推理 > 定义判断",
      label: "报告·定义判断",
      n: 82,
      correct: 58,
      accuracyPct: 70.7,
      targetPct: 80,
      gapPt: 9.3,
    },
    moduleActiveWrong: 255,
    learning: {
      ...emptyCourseSummary("dingyi"),
      lastLessonId: "dingyi-c1-p1",
      lastVisitedAt: 1_700_000_050_000,
    },
    recommendedLessonId: "dingyi-c1-p1",
    recommendedHref: "/tutorials/dingyi/dingyi-c1-p1",
    firstLessonHref: "/tutorials/dingyi/dingyi-c1-p1",
    weakTarget: null,
  };

  const rx = buildTodayPrescription({
    dueItems: [
      {
        courseKey: "dingyi",
        questionId: "q1",
        lessonId: "dingyi-c1-p1",
        dueAt: 1000,
        streak: 0,
        lapses: 1,
        leech: false,
        fsrsStabilityDays: 1,
        errorTags: ["审题"],
        attemptCount: 1,
        latestAttemptAt: 900,
        isDue: true,
      },
      {
        courseKey: "dingyi",
        questionId: "q2",
        lessonId: "dingyi-c1-p1",
        dueAt: 9999999999999,
        streak: 1,
        lapses: 0,
        leech: false,
        fsrsStabilityDays: 3,
        errorTags: [],
        attemptCount: 1,
        latestAttemptAt: 900,
        isDue: false,
      },
    ],
    weakCandidates: [],
    courses: [dingyi, shuliang],
  });

  assert.equal(rx.dueReviewCount, 1);
  assert.equal(rx.primaryWeak?.courseKey, "shuliang");
  assert.equal(rx.primaryWeak?.gapPt, 15.3);
  assert.equal(rx.continueTarget?.courseKey, "dingyi");
  assert.equal(rx.continueTarget?.lastVisitedAt, 1_700_000_050_000);
});

test("countWrongQuestionSetsByPrefix: 合并主路径与多标签路径并按题去重", () => {
  const pathSets = [
    ["资料分析 > 增长率 > 一般增长率", "资料分析 > 综合分析"],
    ["资料分析 > 综合分析"],
    ["资料分析 > 比重 > 现期比重"],
  ];
  assert.equal(
    countWrongQuestionSetsByPrefix(pathSets, "资料分析 > 综合分析"),
    2,
  );
  assert.equal(countWrongQuestionSetsByPrefix(pathSets, "资料分析"), 3);
});

test("selectPracticeQueueWithMeta: due 模式返回精确过滤 poolTotal 且 streak=0 排在 streak>=1 前面", () => {
  const now = 2_000_000;
  const makeCandidate = (id: string, dueAt: number | null, streak: number) => ({
    question: {
      id,
      courseKey: "ziliaofenxi",
      lessonId: "zlx-c1-p1",
      sourceBlockId: id,
      order: 1,
      kind: "choice" as const,
      sourceTier: "real-exam" as const,
      sourceLabel: "2024国考",
      sourcePageNumbers: [],
      methodHintTitle: null,
      isRealQuestion: true,
      stem: "测试题干",
      options: [
        { key: "A", text: "1" },
        { key: "B", text: "2" },
      ],
      answer: "A",
      analysis: [],
      isFiveOption: false,
      keypoints: ["资料分析"],
    },
    lessonTitle: "1.1",
    chapterTitle: "第一章",
    maxGapPt: 0,
    triggerSignals: [],
    progress:
      dueAt === null
        ? null
        : {
            courseKey: "ziliaofenxi",
            questionId: id,
            lessonId: "zlx-c1-p1",
            dueAt,
            isDue: dueAt <= now,
            streak,
            favorite: false,
            errorTags: [],
            attemptCount: 1,
            firstAttemptCorrect: streak > 0,
            latestAttemptCorrect: streak > 0,
            latestAttemptAt: now - 1000,
          },
  });

  const pool = [
    makeCandidate("q-unseen", null, 0),
    makeCandidate("q-future-s1", now + 100_000, 1),
    makeCandidate("q-future-s0", now + 200_000, 0),
    makeCandidate("q-due-s0", now - 5_000, 0),
  ];

  const baseFilter = {
    mode: "due" as const,
    courseKey: "ziliaofenxi",
    chapterTitle: null,
    errorTag: null,
    onlyFourOption: false,
    includeScheduled: false,
    favoritesOnly: false,
    size: 20,
    seed: 1,
  };

  const dueOnly = selectPracticeQueueWithMeta(pool, baseFilter);
  assert.equal(dueOnly.poolTotal, 1);
  assert.deepEqual(
    dueOnly.items.map((i) => i.question.id),
    ["q-due-s0"],
  );

  const withScheduled = selectPracticeQueueWithMeta(pool, {
    ...baseFilter,
    includeScheduled: true,
  });
  assert.equal(withScheduled.poolTotal, 3);
  assert.deepEqual(
    withScheduled.items.map((i) => i.question.id),
    ["q-due-s0", "q-future-s0", "q-future-s1"],
  );
});
