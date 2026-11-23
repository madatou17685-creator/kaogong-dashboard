import test from "node:test";
import assert from "node:assert/strict";
import {
  buildTodayPrescription,
  emptyCourseSummary,
  type CourseCardWorkbenchModel,
} from "./tutorial-workbench-core.ts";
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
  };

  const rx = buildTodayPrescription({
    dueItems: [
      {
        courseKey: "dingyi",
        questionId: "q1",
        lessonId: "dingyi-c1-p1",
        dueAt: 1000,
        streak: 0,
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
