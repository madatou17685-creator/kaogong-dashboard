import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  invalidateIRMemoryCache,
  loadCourseManifestIR,
  loadLessonIR,
} from "./loader.ts";
import { IR_SCHEMA_VERSION, type CourseManifestIR, type LessonIR } from "./types.ts";

function makeManifest(courseKey: string, title: string): CourseManifestIR {
  return {
    irVersion: IR_SCHEMA_VERSION,
    courseKey,
    title,
    subtitle: null,
    moduleName: "资料分析",
    basePath: `/tutorials/${courseKey}`,
    sourceLabel: "测试讲义",
    capabilities: {
      hasPdfSources: false,
      hasVisualOptions: false,
      supportsCalcEstimate: false,
      hasFiveOptionExt: false,
      externalDrillHref: null,
      externalDrillLabel: null,
    },
    generatedAt: "2026-11-24T00:00:00.000Z",
    lessons: [],
    totals: {
      lessons: 1,
      teachBlocks: 1,
      practiceQuestions: 0,
      realExamQuestions: 0,
      handoutDrillQuestions: 0,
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

function makeLesson(courseKey: string, lessonId: string, title: string): LessonIR {
  return {
    irVersion: IR_SCHEMA_VERSION,
    courseKey,
    lessonId,
    title,
    subtitle: null,
    order: 1,
    chapterTitle: "第一章",
    groupTitle: null,
    keypoints: [],
    intro: null,
    triggerCard: null,
    teachBlocks: [],
    practiceQuestions: [],
    practiceGroups: [],
    sourcePages: [],
    cleaning: {
      originalBlockCount: 0,
      teachBlockCount: 0,
      practiceQuestionCount: 0,
      removedSourceCompare: 0,
      removedStepDrill: 0,
      removedDuplicateArgStructure: 0,
      removedDuplicateCalcInput: 0,
      convertedCalcInput: 0,
      extractedPdfPages: 0,
      restoredOptionNotes: 0,
      normalizedSourceLabels: 0,
      markedGmatOrFiveOption: 0,
      splitPracticeGroups: 0,
    },
  };
}

test("ir loader: prebuilt JSON 命中 mtime/size 缓存并在文件更新或主动清理后失效", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "kg-ir-cache-"));
  try {
    invalidateIRMemoryCache();
    const irDir = path.join(root, "content", ".ir", "ziliaofenxi");
    const lessonsDir = path.join(irDir, "lessons");
    mkdirSync(lessonsDir, { recursive: true });

    const manifestPath = path.join(irDir, "manifest.json");
    const lessonPath = path.join(lessonsDir, "demo-lesson.json");

    writeFileSync(
      manifestPath,
      JSON.stringify(makeManifest("ziliaofenxi", "第一版讲义")),
      "utf8",
    );
    writeFileSync(
      lessonPath,
      JSON.stringify(makeLesson("ziliaofenxi", "demo-lesson", "第一版课节")),
      "utf8",
    );

    const m1 = loadCourseManifestIR("ziliaofenxi", root);
    const m2 = loadCourseManifestIR("ziliaofenxi", root);
    assert.ok(m1);
    assert.strictEqual(m1, m2, "未变更前两次读取应命中同一对象引用");

    const l1 = loadLessonIR("ziliaofenxi", "demo-lesson", root);
    const l2 = loadLessonIR("ziliaofenxi", "demo-lesson", root);
    assert.ok(l1);
    assert.strictEqual(l1, l2, "未变更前课节 IR 应命中同一对象引用");

    // 改变内容（同时保证字节大小发生变化）后应自动失效重读
    writeFileSync(
      manifestPath,
      JSON.stringify(makeManifest("ziliaofenxi", "第二版更长标题的讲义")),
      "utf8",
    );
    writeFileSync(
      lessonPath,
      JSON.stringify(makeLesson("ziliaofenxi", "demo-lesson", "第二版更长标题的课节")),
      "utf8",
    );

    const m3 = loadCourseManifestIR("ziliaofenxi", root);
    const l3 = loadLessonIR("ziliaofenxi", "demo-lesson", root);
    assert.equal(m3?.title, "第二版更长标题的讲义");
    assert.equal(l3?.title, "第二版更长标题的课节");
    assert.notStrictEqual(m3, m1);

    invalidateIRMemoryCache();
    const m4 = loadCourseManifestIR("ziliaofenxi", root);
    assert.notStrictEqual(m4, m3, "invalidateIRMemoryCache 后应重新从磁盘解析");
  } finally {
    invalidateIRMemoryCache();
    rmSync(root, { recursive: true, force: true });
  }
});
