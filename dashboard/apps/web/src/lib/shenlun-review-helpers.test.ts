import assert from "node:assert/strict";
import test from "node:test";
import {
  buildShenlunErrorCauseProfile,
  extractCandidateGoldSentences,
  pickRecommendedNextShenlunLesson,
} from "./shenlun-review-helpers.ts";

test("buildShenlunErrorCauseProfile separates small-question and essay prescriptions for shared cause keys", () => {
  const profile = buildShenlunErrorCauseProfile([
    { itemKind: "point", errorCauses: ["format-defect"] },
    { itemKind: "essay_criterion", errorCauses: ["format-defect"] },
  ]);

  assert.equal(profile.length, 2);
  const smallEntry = profile.find((p) => !p.isEssay);
  const essayEntry = profile.find((p) => p.isEssay);
  assert.ok(smallEntry);
  assert.ok(essayEntry);
  assert.equal(smallEntry.prescription.slug, "sl-09-gongwen-format-structure");
  assert.equal(essayEntry.prescription.slug, "sl-12-essay-thesis-subpoints");
  assert.equal(smallEntry.scopeTag, "小题");
  assert.equal(essayEntry.scopeTag, "大作文");
});

test("pickRecommendedNextShenlunLesson prioritizes top unmastered error-cause lesson over sequence", () => {
  const rows = [
    { slug: "sl-01-audit-reading", order: 1, status: "unstarted" },
    { slug: "sl-09-gongwen-format-structure", order: 9, status: "unstarted" },
    { slug: "sl-15-essay-ending-diagnosis", order: 15, status: "methods_read" },
  ];
  const profile = buildShenlunErrorCauseProfile([
    { itemKind: "point", errorCauses: ["format-defect"] },
    { itemKind: "point", errorCauses: ["format-defect"] },
  ]);

  const rec = pickRecommendedNextShenlunLesson(rows, profile);
  assert.equal(rec.reason, "error-cause");
  assert.equal(rec.lesson.slug, "sl-09-gongwen-format-structure");
  assert.equal(rec.errorCauseCount, 2);
});

test("pickRecommendedNextShenlunLesson follows 01->15 sequence instead of jumping to visited lesson 15", () => {
  const rows = [
    { slug: "sl-01-audit-reading", order: 1, status: "unstarted" },
    { slug: "sl-02-refine-compress", order: 2, status: "unstarted" },
    { slug: "sl-15-essay-ending-diagnosis", order: 15, status: "methods_read" },
  ];
  const rec = pickRecommendedNextShenlunLesson(rows, []);
  assert.equal(rec.reason, "sequence");
  assert.equal(rec.lesson.slug, "sl-01-audit-reading");
});

test("extractCandidateGoldSentences strips numbering, filters bounds, skips placeholders, and deduplicates", () => {
  const draft = [
    "太短了。",
    "1. 坚持产教深度融合，打通技能人才培养与产业发展之间的最后一公里。",
    "【分论点占位句】",
    "一、推动基层治理重心下移，依托数字化网格实现诉求快速响应与闭环处置！",
    "1. 坚持产教深度融合，打通技能人才培养与产业发展之间的最后一公里。",
    "唯有厚植耐心资本生态，方能引导长期资金投早投小、陪跑硬科技企业成长？",
  ].join("\n");
  const candidates = extractCandidateGoldSentences(draft);
  assert.equal(candidates.length, 3);
  assert.equal(
    candidates[0],
    "坚持产教深度融合，打通技能人才培养与产业发展之间的最后一公里",
  );
  assert.equal(
    candidates[1],
    "推动基层治理重心下移，依托数字化网格实现诉求快速响应与闭环处置",
  );
  assert.equal(
    candidates[2],
    "唯有厚植耐心资本生态，方能引导长期资金投早投小、陪跑硬科技企业成长",
  );
});
