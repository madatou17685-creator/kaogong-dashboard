import assert from "node:assert/strict";
import test from "node:test";
import { SHENLUN_ARSENAL_CARDS } from "../shenlun-arsenal/index.ts";
import { readShenlunBankManifest } from "../shenlun-bank-io.ts";
import { SHENLUN_ESSAY_DRILLS } from "../shenlun-essay-drills.ts";
import {
  GONGWEN_FORMAT_SPECIMENS,
  getGongwenFormatSpecimen,
} from "../shenlun-gongwen-specimens.ts";
import {
  createDefaultProfile,
  layoutBlock,
  withProfile,
} from "../shenlun-layout/index.ts";
import { readShenlunMethodModelManifest } from "../shenlun-method-model-io.ts";
import {
  CURRICULUM_ERROR_CAUSE_PRESCRIPTIONS,
  LEGACY_SHENLUN_SLUG_MAP,
  SHENLUN_CHEATSHEET_TABS,
  SHENLUN_DRAFT_DIFF_BLOCKS,
  SHENLUN_LESSONS,
  SHENLUN_REFERENCE_BLOCKS,
  SHENLUN_TRACKS,
  getAdjacentShenlunLessons,
  getCheatsheetTabForQuestionType,
  getLessonBlueprintPriority,
  getLessonsForTrack,
  getPrimaryLessonForQuestionType,
  getPrimaryWorkedExampleIndex,
  getShenlunErrorCausePrescription,
  getShenlunLesson,
  guidedExampleQuestionId,
  resolveCurriculumLessonStatus,
  resolveShenlunCurriculumSlug,
} from "./index.ts";

test("申论工坊 v5：6 篇 15 讲结构连续、零选择题、示范/带练/实战严格三题分离", () => {
  assert.equal(SHENLUN_TRACKS.length, 6);
  assert.equal(SHENLUN_LESSONS.length, 15);

  const slugs = new Set<string>();
  const guidedKeys = new Set<string>();
  const globalUsedKeys = new Map<string, string>();
  const trackIds = new Set(SHENLUN_TRACKS.map((t) => t.id));

  for (let i = 0; i < SHENLUN_LESSONS.length; i += 1) {
    const lesson = SHENLUN_LESSONS[i]!;
    assert.equal(lesson.order, i + 1, `order 不连续: ${lesson.slug}`);
    assert.equal(lesson.code, String(i + 1).padStart(2, "0"));
    assert.ok(!slugs.has(lesson.slug), `重复 slug: ${lesson.slug}`);
    slugs.add(lesson.slug);
    assert.ok(trackIds.has(lesson.trackId), `非法 trackId: ${lesson.trackId}`);

    // 页顶极简动作条（取代 30 秒识别卡）
    assert.ok(lesson.actionStrip.principle.length >= 12);
    assert.ok(
      lesson.actionStrip.steps.length >= 3 && lesson.actionStrip.steps.length <= 4,
    );
    assert.ok(lesson.actionStrip.redLine.length >= 10);

    // Tab 1 示范题：1–2 道真题逐刀演示（严禁回忆重构卷、严禁红笔对照串题）
    assert.ok(
      lesson.workedExamples.length >= 1 && lesson.workedExamples.length <= 2,
      `示范题数量应为 1–2 道: ${lesson.slug}`,
    );
    const workedSet = new Set(lesson.workedExamples.map((w) => w.questionKey));
    assert.equal(workedSet.size, lesson.workedExamples.length, `示范题内重复: ${lesson.slug}`);
    for (const we of lesson.workedExamples) {
      assert.ok(
        !we.questionKey.startsWith("jiangsu-a-2026/"),
        `示范题不应使用回忆重构卷: ${lesson.slug} -> ${we.questionKey}`,
      );
      assert.ok(
        !globalUsedKeys.has(we.questionKey),
        `跨讲题池重复（示范）: ${we.questionKey} 已用于 ${globalUsedKeys.get(we.questionKey)}，又出现在 ${lesson.slug}`,
      );
      globalUsedKeys.set(we.questionKey, `${lesson.slug}:worked`);
      if (we.embeddedDiff) {
        assert.equal(
          we.embeddedDiff.questionKey,
          we.questionKey,
          `红笔对照串题: ${lesson.slug} worked=${we.questionKey} diff=${we.embeddedDiff.questionKey}`,
        );
      }
    }

    // Tab 2 带练题：全局唯一、不与示范/实战重复、且不用回忆重构卷
    const gk = lesson.guidedExample.questionKey;
    assert.ok(!guidedKeys.has(gk), `例题带练主真题跨讲重复: ${gk} (${lesson.slug})`);
    guidedKeys.add(gk);
    assert.ok(
      !globalUsedKeys.has(gk),
      `跨讲题池重复（带练）: ${gk} 已用于 ${globalUsedKeys.get(gk)}，又出现在 ${lesson.slug}`,
    );
    globalUsedKeys.set(gk, `${lesson.slug}:guided`);
    assert.ok(
      !workedSet.has(gk),
      `Tab 1 示范题与 Tab 2 带练题重复: ${gk} (${lesson.slug})`,
    );
    assert.ok(
      !lesson.practiceKeys.includes(gk),
      `Tab 2 带练题与 Tab 3 实战题重复: ${gk} (${lesson.slug})`,
    );
    for (const pk of lesson.practiceKeys) {
      assert.ok(
        !workedSet.has(pk),
        `Tab 1 示范题与 Tab 3 实战题重复: ${pk} (${lesson.slug})`,
      );
      assert.ok(
        !pk.startsWith("jiangsu-a-2026/"),
        `实战主干题不应使用回忆重构卷: ${lesson.slug} -> ${pk}`,
      );
      assert.ok(
        !globalUsedKeys.has(pk),
        `跨讲题池重复（实战）: ${pk} 已用于 ${globalUsedKeys.get(pk)}，又出现在 ${lesson.slug}`,
      );
      globalUsedKeys.set(pk, `${lesson.slug}:practice`);
    }
    assert.ok(
      !gk.startsWith("jiangsu-a-2026/"),
      `带练主真题不应使用回忆重构卷: ${lesson.slug} -> ${gk}`,
    );
    assert.ok(lesson.guidedExample.writeTargetChars >= 180);
    assert.equal(guidedExampleQuestionId(lesson.slug), `guided:${lesson.slug}`);

    // 防剧透门禁：08 讲参考附表不得剧透带练题「阅读推广 / 阅读推销」
    if (lesson.slug === "sl-08-analysis-compare" && lesson.referenceBlocks) {
      const serialized = JSON.stringify(lesson.referenceBlocks);
      assert.ok(
        !serialized.includes("阅读推广") && !serialized.includes("阅读推销"),
        "第 08 讲 Tab 1 附表不得剧透 Tab 2 带练题（阅读推广/阅读推销）",
      );
    }
  }

  for (const track of SHENLUN_TRACKS) {
    assert.ok(getLessonsForTrack(track.id).length >= 1, `模块无课节: ${track.id}`);
  }
});

test("申论工坊 v5：15 讲所有示范题与带练题 100% 命中 44 份小题模型或 17 份大作文拆题模型", () => {
  const bank = readShenlunBankManifest();
  const mm = readShenlunMethodModelManifest();
  assert.ok(bank.data, "题库 manifest 未就绪");
  assert.ok(mm.data, "方法模型 manifest 未就绪");

  const bankKeys = new Set(bank.data.questions.map((q) => q.questionKey));
  const bankQuestionTypeByKey = new Map(
    bank.data.questions.map((q) => [q.questionKey, q.questionType]),
  );
  const modelKeys = new Set(mm.data.models.map((m) => m.questionKey));
  const essayKeys = new Set(SHENLUN_ESSAY_DRILLS.map((d) => d.questionKey));
  const arsenalIds = new Set(SHENLUN_ARSENAL_CARDS.map((c) => c.id));

  for (const lesson of SHENLUN_LESSONS) {
    for (const we of lesson.workedExamples) {
      assert.ok(bankKeys.has(we.questionKey), `示范题不在主库: ${we.questionKey}`);
      if (we.kind === "small") {
        assert.ok(modelKeys.has(we.questionKey), `小题示范题缺模型: ${we.questionKey}`);
      } else {
        assert.ok(essayKeys.has(we.questionKey), `大作文示范题缺模型: ${we.questionKey}`);
      }
      if (we.gongwenTierId) {
        assert.equal(getGongwenFormatSpecimen(we.gongwenTierId).id, we.gongwenTierId);
      }
    }

    const ge = lesson.guidedExample;
    assert.ok(bankKeys.has(ge.questionKey), `带练题不在主库: ${ge.questionKey}`);
    if (ge.kind === "small") {
      assert.ok(modelKeys.has(ge.questionKey), `小题带练题缺模型: ${ge.questionKey}`);
    } else {
      assert.ok(essayKeys.has(ge.questionKey), `大作文带练题缺模型: ${ge.questionKey}`);
      assert.ok(ge.essayFocusSection, `大作文缺少 essayFocusSection: ${lesson.slug}`);
      assert.ok(ge.writeTargetChars >= 1000, `大作文带练应提供完整千字格纸: ${lesson.slug}`);
      assert.ok(ge.minPassChars && ge.minPassChars >= 100 && ge.minPassChars <= 300);
    }

    assert.ok(lesson.practiceKeys.length >= 1, `配套真题不足: ${lesson.slug}`);
    for (const qk of lesson.practiceKeys) {
      assert.ok(bankKeys.has(qk), `不存在的实战题 key: ${qk} (in ${lesson.slug})`);
      if (lesson.trackId === "foundation") {
        const qType = bankQuestionTypeByKey.get(qk);
        assert.equal(
          qType,
          "归纳概括",
          `篇 01 基础课实战题必须为纯归纳概括小题，严禁错挂公文题: ${lesson.slug} -> ${qk} (${qType})`,
        );
      }
    }
    for (const cid of lesson.linkedArsenalIds) {
      assert.ok(arsenalIds.has(cid), `不存在的素材卡 ID: ${cid} (in ${lesson.slug})`);
    }
  }
});

test("申论工坊 v5：旧 slug 全量映射、状态继承、主考省示范排序与错因处方全部贯通", () => {
  for (const [legacy, target] of Object.entries(LEGACY_SHENLUN_SLUG_MAP)) {
    assert.equal(resolveShenlunCurriculumSlug(legacy), target);
    assert.equal(getShenlunLesson(legacy)?.slug, target);
  }

  // 旧 23 讲 slug 状态无损继承
  assert.equal(
    resolveCurriculumLessonStatus(
      { "sl-15-zhejiang-short-review": { status: "mastered" } },
      "sl-11-zhejiang-short-review",
    ),
    "methods_read",
  );
  assert.equal(
    resolveCurriculumLessonStatus(
      {
        "sl-15-zhejiang-short-review": { status: "methods_read" },
        "sl-11-zhejiang-short-review": { status: "mastered" },
      },
      "sl-11-zhejiang-short-review",
    ),
    "mastered",
  );

  const adjFirst = getAdjacentShenlunLessons(SHENLUN_LESSONS[0]!.slug);
  assert.equal(adjFirst.prev, null);
  assert.equal(adjFirst.next?.slug, SHENLUN_LESSONS[1]!.slug);

  // 通用全题型模式：全部 15 讲保持 core 核心地位（不按省份降级为拓展选学）
  const shortReviewLesson = getShenlunLesson("sl-11-zhejiang-short-review")!;
  assert.equal(getLessonBlueprintPriority(shortReviewLesson, "zhejiang-a"), "core");
  assert.equal(getLessonBlueprintPriority(shortReviewLesson, "guangdong"), "core");

  // 多例题课节按考区偏好定位默认示范题
  const lesson10 = getShenlunLesson("sl-10-gongwen-practical")!;
  assert.equal(getPrimaryWorkedExampleIndex(lesson10, "jiangsu-a"), 0);
  assert.equal(getPrimaryWorkedExampleIndex(lesson10, "guangdong"), 1);

  assert.equal(
    getPrimaryLessonForQuestionType("公文写作", true).slug,
    "sl-11-zhejiang-short-review",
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
    assert.ok(getShenlunLesson(rxSmall.slug), `小题错因处方无效: ${cause}`);
    assert.ok(getShenlunLesson(rxEssay.slug), `作文错因处方无效: ${cause}`);
    assert.ok(!rxSmall.practiceHref.startsWith("/shenlun/drills"), `不应指向已裁撤的 drills: ${rxSmall.practiceHref}`);
    assert.ok(!rxEssay.practiceHref.startsWith("/shenlun/drills"), `不应指向已裁撤的 drills: ${rxEssay.practiceHref}`);
  }
});

test("申论工坊 v5：5 档公文 25 格视觉图鉴全部通过 shenlun-layout 精确排版", () => {
  assert.equal(GONGWEN_FORMAT_SPECIMENS.length, 5);
  const profile = withProfile(createDefaultProfile(), { columns: 25 });

  for (const tier of GONGWEN_FORMAT_SPECIMENS) {
    const skelLines = tier.skeletonText.split("\n");
    assert.equal(
      tier.skeletonParagraphMetas.length,
      skelLines.length,
      `骨架段落 meta 行数不匹配: ${tier.id}`,
    );
    const skelLayout = layoutBlock(
      {
        blockId: `skel-${tier.id}`,
        blockTitle: tier.tierLabel,
        text: tier.skeletonText,
        capacity: tier.skeletonCapacity,
        paragraphs: [...tier.skeletonParagraphMetas],
      },
      profile,
    );
    assert.ok(skelLayout.rows.length >= 4, `骨架排布行数异常: ${tier.id}`);
    assert.ok(tier.genres.length >= 1);

    for (const genre of tier.genres) {
      const sampleLines = genre.sampleText.split("\n");
      assert.equal(
        genre.sampleParagraphMetas.length,
        sampleLines.length,
        `真题示范段落 meta 行数不匹配: ${genre.id}`,
      );
      const sampleLayout = layoutBlock(
        {
          blockId: `sample-${genre.id}`,
          blockTitle: genre.sampleTitle,
          text: genre.sampleText,
          capacity: Math.max(genre.sampleWordLimit, 300),
          paragraphs: [...genre.sampleParagraphMetas],
        },
        profile,
      );
      assert.ok(sampleLayout.physicalCellCount > 0);
    }
  }
});

test("申论工坊 v5：已迁入的 5 栏速查与 15+3 复用积木零死块", () => {
  assert.equal(SHENLUN_CHEATSHEET_TABS.length, 5);
  assert.equal(SHENLUN_REFERENCE_BLOCKS.length, 15);
  assert.equal(SHENLUN_DRAFT_DIFF_BLOCKS.length, 3);

  const usedRefIds = new Set<string>();
  const usedDiffIds = new Set<string>();
  for (const lesson of SHENLUN_LESSONS) {
    for (const block of lesson.referenceBlocks ?? []) {
      usedRefIds.add(block.id);
    }
    for (const we of lesson.workedExamples) {
      if (we.embeddedDiff) usedDiffIds.add(we.embeddedDiff.id);
    }
  }

  for (const block of SHENLUN_REFERENCE_BLOCKS) {
    assert.ok(usedRefIds.has(block.id), `存在未被 15 讲引用的参考死积木: ${block.id}`);
  }
  for (const diff of SHENLUN_DRAFT_DIFF_BLOCKS) {
    assert.ok(usedDiffIds.has(diff.id), `存在未被 15 讲引用的 diff 死积木: ${diff.id}`);
  }

  assert.equal(getCheatsheetTabForQuestionType("公文写作", true), "gongwen-format");
  assert.equal(getCheatsheetTabForQuestionType("归纳概括", false), "compress-expr");
  assert.equal(getCheatsheetTabForQuestionType("综合写作", false), "essay-skeleton");
  assert.equal(getCheatsheetTabForQuestionType("提出对策", false), "audit-reading");
});
