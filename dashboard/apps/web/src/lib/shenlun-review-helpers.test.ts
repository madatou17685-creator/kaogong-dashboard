import assert from "node:assert/strict";
import test from "node:test";
import {
  buildShenlunErrorCauseProfile,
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
