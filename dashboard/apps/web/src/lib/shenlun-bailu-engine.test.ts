import test from "node:test";
import assert from "node:assert/strict";
import {
  detectBailuSignalSpans,
  getBailuAnnotationTags,
  predictBailuAudit,
} from "./shenlun-bailu-engine.ts";

test("predictBailuAudit predicts 150-char anomaly and requirement translations", () => {
  const res = predictBailuAudit({
    questionType: "归纳概括",
    prompt: "请概括M农场的做法。",
    requirements: ["全面、准确、有条理，内容具体，不超过150字"],
    wordLimit: { min: null, max: 150, label: "不超过150字" },
  });
  assert.equal(res.estimatedLines, 6);
  assert.match(res.estimatedSentences, /3 句/);
  assert.ok(res.anomalyNote?.includes("150 字"));
  assert.ok(res.requirementHints.some((h) => h.keyword === "内容具体"));
  assert.ok(res.requirementHints.some((h) => h.keyword === "条理/逻辑"));
});

test("predictBailuAudit flags needsProblemSection for targeted countermeasure", () => {
  const res = predictBailuAudit({
    questionType: "提出对策",
    prompt: "请结合给定资料，提出可行性建议。",
    requirements: ["有针对性，可行性强，不超过300字"],
    wordLimit: { min: null, max: 300, label: "不超过300字" },
  });
  assert.equal(res.needsProblemSection, true);
  assert.ok(res.requirementHints.some((h) => h.keyword === "先写问题"));
});

test("detectBailuSignalSpans finds transition, progression, and conclusion words", () => {
  const text = "虽然投入很大，但是效果显著。更重要的是，专家指出这因此成为核心路径。";
  const spans = detectBailuSignalSpans(text);
  assert.ok(spans.some((s) => s.kind === "transition"));
  assert.ok(spans.some((s) => s.kind === "progression"));
  assert.ok(spans.some((s) => s.kind === "conclusion"));
});

test("getBailuAnnotationTags adapts to 3W 中好坏策 for 综合分析", () => {
  const tags = getBailuAnnotationTags("综合分析");
  assert.equal(tags[0]?.shortLabel, "中");
  assert.equal(tags[1]?.shortLabel, "好");
  assert.equal(tags[2]?.shortLabel, "坏");
  assert.equal(tags[4]?.shortLabel, "策");
});

test("predictBailuAudit handles approx wordLimit labels and GD gongwen problem+countermeasure", () => {
  const approx = predictBailuAudit({
    questionType: "综合分析",
    prompt: "谈谈对划线句的理解。",
    requirements: ["250字左右"],
    wordLimit: { min: null, max: null, label: "250字左右" },
  });
  assert.equal(approx.maxChars, 250);
  assert.equal(approx.estimatedLines, 10);

  const gdGongwen = predictBailuAudit({
    questionType: "公文写作",
    prompt: "草拟调研汇报中存在问题和对策建议两部分主要内容。",
    requirements: ["不超过300字"],
    wordLimit: { min: null, max: 300, label: "不超过300字" },
  });
  assert.equal(gdGongwen.needsProblemSection, true);

  const spans = detectBailuSignalSpans("打通最后一公里，避免冷却退却，不能却步。");
  assert.equal(spans.length, 0);
});
