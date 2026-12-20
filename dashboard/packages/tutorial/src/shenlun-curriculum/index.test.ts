import assert from "node:assert/strict";
import test from "node:test";
import { SHENLUN_ARSENAL_CARDS } from "../shenlun-arsenal/index.ts";
import { readShenlunBankManifest } from "../shenlun-bank-io.ts";
import { SHENLUN_ESSAY_DRILLS } from "../shenlun-essay-drills.ts";
import { readShenlunMethodModelManifest } from "../shenlun-method-model-io.ts";
import {
  CURRICULUM_ERROR_CAUSE_PRESCRIPTIONS,
  LEGACY_SHENLUN_SLUG_MAP,
  SHENLUN_LESSONS,
  SHENLUN_TRACKS,
  getAdjacentShenlunLessons,
  getLessonBlueprintPriority,
  getLessonMicroPractices,
  getLessonsForTrack,
  getPrimaryLessonForQuestionType,
  getShenlunErrorCausePrescription,
  getShenlunLesson,
  guidedExampleQuestionId,
  resolveCurriculumLessonStatus,
  resolveShenlunCurriculumSlug,
} from "./index.ts";
import { SHENLUN_METHOD_LESSONS } from "../shenlun-method/index.ts";

test("申论新版课程 v2：7 大模块 23 讲结构连续、Tab 1 精简无重复母题", () => {
  assert.equal(SHENLUN_TRACKS.length, 7);
  assert.equal(SHENLUN_LESSONS.length, 23);

  const slugs = new Set<string>();
  const guidedKeys = new Set<string>();
  const trackIds = new Set(SHENLUN_TRACKS.map((t) => t.id));

  for (let i = 0; i < SHENLUN_LESSONS.length; i += 1) {
    const lesson = SHENLUN_LESSONS[i]!;
    assert.equal(lesson.order, i + 1, `order 不连续: ${lesson.slug}`);
    assert.equal(lesson.code, String(i + 1).padStart(2, "0"));
    assert.ok(!slugs.has(lesson.slug), `重复 slug: ${lesson.slug}`);
    slugs.add(lesson.slug);
    assert.ok(trackIds.has(lesson.trackId), `非法 trackId: ${lesson.trackId}`);
    assert.ok(lesson.triggerCard.summary.length >= 15);
    assert.ok(lesson.triggerCard.signals.length >= 2);
    assert.ok(lesson.triggerCard.redLines.length >= 1);
    assert.ok(lesson.teachBlocks.length >= 2, `教学积木不足 2 个: ${lesson.slug}`);

    // Tab 2「例题带练」主真题唯一且不与 Tab 3 重复
    const gk = lesson.guidedExample.questionKey;
    assert.ok(!guidedKeys.has(gk), `例题带练主真题重复: ${gk} (${lesson.slug})`);
    guidedKeys.add(gk);
    assert.ok(
      !lesson.practiceKeys.includes(gk),
      `Tab 2 例题与 Tab 3 实战真题重复: ${gk} (${lesson.slug})`,
    );
    assert.ok(lesson.guidedExample.writeTargetChars >= 60);
    assert.equal(guidedExampleQuestionId(lesson.slug), `guided:${lesson.slug}`);
  }

  for (const track of SHENLUN_TRACKS) {
    assert.ok(getLessonsForTrack(track.id).length >= 2, `模块课节过少: ${track.id}`);
  }
});

test("申论新版课程 v2：23 讲例题带练 100% 命中 44 份小题模型或 17 份大作文拆题模型", () => {
  const bank = readShenlunBankManifest();
  const mm = readShenlunMethodModelManifest();
  assert.ok(bank.data, "题库 manifest 未就绪");
  assert.ok(mm.data, "方法模型 manifest 未就绪");

  const bankKeys = new Set(bank.data.questions.map((q) => q.questionKey));
  const modelKeys = new Set(mm.data.models.map((m) => m.questionKey));
  const essayKeys = new Set(SHENLUN_ESSAY_DRILLS.map((d) => d.questionKey));
  const arsenalIds = new Set(SHENLUN_ARSENAL_CARDS.map((c) => c.id));

  for (const lesson of SHENLUN_LESSONS) {
    const ge = lesson.guidedExample;
    assert.ok(bankKeys.has(ge.questionKey), `例题不在 61 题主库: ${ge.questionKey}`);
    if (ge.kind === "small") {
      assert.ok(
        modelKeys.has(ge.questionKey),
        `小题例题未命中 44 份句级透视模型: ${ge.questionKey} (${lesson.slug})`,
      );
    } else {
      assert.ok(
        essayKeys.has(ge.questionKey),
        `大作文例题未命中 17 份拆题模型: ${ge.questionKey} (${lesson.slug})`,
      );
      assert.ok(ge.essayFocusSection, `大作文缺少 essayFocusSection: ${lesson.slug}`);
    }

    assert.ok(lesson.practiceKeys.length >= 2, `配套真题不足: ${lesson.slug}`);
    for (const qk of lesson.practiceKeys) {
      assert.ok(bankKeys.has(qk), `不存在的真题 key: ${qk} (in ${lesson.slug})`);
    }
    for (const cid of lesson.linkedArsenalIds) {
      assert.ok(arsenalIds.has(cid), `不存在的武器库卡片 ID: ${cid} (in ${lesson.slug})`);
    }
  }
});

test("申论新版课程 v2：旧 slug 映射、状态继承、相邻导航与错因处方全部贯通", () => {
  for (const [legacy, target] of Object.entries(LEGACY_SHENLUN_SLUG_MAP)) {
    assert.equal(resolveShenlunCurriculumSlug(legacy), target);
    assert.equal(getShenlunLesson(legacy)?.slug, target);
  }

  assert.equal(
    resolveCurriculumLessonStatus(
      { "c01-audit-and-line-predict": { status: "mastered" } },
      "sl-01-audit-elements",
    ),
    "methods_read",
  );
  assert.equal(
    resolveCurriculumLessonStatus(
      {
        "c01-audit-and-line-predict": { status: "methods_read" },
        "sl-01-audit-elements": { status: "mastered" },
      },
      "sl-01-audit-elements",
    ),
    "mastered",
  );

  const adjFirst = getAdjacentShenlunLessons(SHENLUN_LESSONS[0]!.slug);
  assert.equal(adjFirst.prev, null);
  assert.equal(adjFirst.next?.slug, SHENLUN_LESSONS[1]!.slug);

  const zjShort = getShenlunLesson("sl-15-zhejiang-short-review")!;
  assert.equal(getLessonBlueprintPriority(zjShort, "zhejiang-a"), "high-freq");
  assert.equal(getLessonBlueprintPriority(zjShort, "guangdong"), "extended");

  assert.equal(
    getPrimaryLessonForQuestionType("公文写作", true).slug,
    "sl-15-zhejiang-short-review",
  );
  for (const rx of Object.values(CURRICULUM_ERROR_CAUSE_PRESCRIPTIONS)) {
    assert.ok(getShenlunLesson(rx.slug), `错因处方指向无效 slug: ${rx.slug}`);
  }
  const all12Causes = [
    "audit-drift",
    "material-miss",
    "process-as-result",
    "grouping-weak",
    "word-overflow",
    "format-defect",
    "thesis-drift",
    "hollow-argument",
    "logic-overlap",
    "material-copy",
    "word-shortfall",
    "tone-mismatch",
  ];
  for (const cause of all12Causes) {
    const rxSmall = getShenlunErrorCausePrescription(cause, { isEssay: false });
    const rxEssay = getShenlunErrorCausePrescription(cause, { isEssay: true });
    assert.ok(getShenlunLesson(rxSmall.slug), `小题错因处方无效: ${cause} -> ${rxSmall.slug}`);
    assert.ok(getShenlunLesson(rxEssay.slug), `作文错因处方无效: ${cause} -> ${rxEssay.slug}`);
  }
  assert.equal(
    getShenlunErrorCausePrescription("audit-drift", { isEssay: true }).slug,
    "sl-16-essay-thesis",
  );
  assert.equal(
    getShenlunErrorCausePrescription("format-defect", { isEssay: true }).slug,
    "sl-18-essay-subpoints",
  );
  assert.equal(
    getShenlunErrorCausePrescription("format-defect", { isEssay: false }).slug,
    "sl-12-gongwen-format",
  );
});

test("申论新版课程 v2：23 道方法论自测题全部盘活，且例题带练不依赖回忆重构卷 jiangsu-a-2026", () => {
  const allMethodMpIds = new Set<string>();
  for (const lesson of SHENLUN_METHOD_LESSONS) {
    for (const block of lesson.blocks) {
      if (block.type === "micro-practice") {
        allMethodMpIds.add(block.id);
      }
    }
  }

  const revivedIds = new Set<string>();
  for (const lesson of SHENLUN_LESSONS) {
    assert.ok(
      !lesson.guidedExample.questionKey.startsWith("jiangsu-a-2026/"),
      `回忆重构卷不应作为课程主例题: ${lesson.slug} -> ${lesson.guidedExample.questionKey}`,
    );
    for (const mp of getLessonMicroPractices(lesson.slug)) {
      revivedIds.add(mp.id);
    }
  }

  assert.ok(allMethodMpIds.size >= 23, `原方法论自测题应不少于 23 道，当前 ${allMethodMpIds.size}`);
  for (const id of allMethodMpIds) {
    assert.ok(revivedIds.has(id), `自测题未被课程盘活: ${id}`);
  }
});
