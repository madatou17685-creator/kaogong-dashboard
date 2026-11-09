import test from "node:test";
import assert from "node:assert/strict";
import {
  SHENLUN_ESSAY_COMPARE_DISCLAIMER,
  compareShenlunEssayAnswer,
  normalizeShenlunEssayText,
  splitShenlunEssaySegments,
  suggestionForShenlunEssayCoverage,
} from "./shenlun-essay-compare.ts";

test("归一化去掉空白、标点并统一大小写", () => {
  assert.equal(
    normalizeShenlunEssayText(" 文化创新，赋能“新质生产力”！ "),
    normalizeShenlunEssayText("文化创新赋能新质生产力"),
  );
});

test("参考句按句号/逗号切片段，引号内容单独保留", () => {
  const segments = splitShenlunEssaySegments(
    "以资源活化固本，让文化创新“有根可依”。",
  );
  assert.deepEqual(segments, ["以资源活化固本", "让文化创新", "“有根可依”"]);
});

test("完全照抄骨架句：覆盖率 100%，建议已掌握", () => {
  const model = [
    { role: "分论点1", text: "以资源活化固本，让文化创新“有根可依”。" },
  ];
  const result = compareShenlunEssayAnswer({
    answer: "以资源活化固本，让文化创新“有根可依”。",
    model,
  });
  assert.equal(result.coverage, 1);
  assert.equal(result.roles[0]?.hitCount, 3);
  assert.equal(result.suggestion, "correct");
  assert.equal(result.suggestionLabel, "已掌握");
  assert.equal(result.disclaimer, SHENLUN_ESSAY_COMPARE_DISCLAIMER);
});

test("去掉标点、用自己的话复述仍能命中", () => {
  const model = [
    { role: "分论点1", text: "以资源活化固本，让文化创新“有根可依”。" },
  ];
  const result = compareShenlunEssayAnswer({
    answer: "以资源活化固本，让文化创新有根可依",
    model,
  });
  assert.equal(result.coverage, 1);
  assert.equal(result.suggestion, "correct");
});

test("只写到一半：覆盖率在部分掌握区间", () => {
  const model = [
    { role: "分论点1", text: "以资源活化固本，让文化创新“有根可依”。" },
  ];
  const result = compareShenlunEssayAnswer({
    answer: "以资源活化固本。",
    model,
  });
  assert.ok(result.coverage > 0 && result.coverage < 0.8);
  assert.equal(result.suggestion, "partial");
});

test("空作答：覆盖率 0，建议需复习", () => {
  const model = [
    { role: "分论点1", text: "以资源活化固本，让文化创新“有根可依”。" },
  ];
  const result = compareShenlunEssayAnswer({ answer: "   ", model });
  assert.equal(result.coverage, 0);
  assert.equal(result.suggestion, "wrong");
  assert.equal(result.roles[0]?.hitCount, 0);
});

test("建议自评边界：35% 部分掌握，80% 已掌握", () => {
  assert.equal(suggestionForShenlunEssayCoverage(0.34), "wrong");
  assert.equal(suggestionForShenlunEssayCoverage(0.35), "partial");
  assert.equal(suggestionForShenlunEssayCoverage(0.799), "partial");
  assert.equal(suggestionForShenlunEssayCoverage(0.8), "correct");
  assert.equal(suggestionForShenlunEssayCoverage(0, true), "wrong");
});

test("关键词按斜杠拆分，标题短语命中有标记", () => {
  const model = [{ role: "总论点", text: "文化创新赋能新质生产力。" }];
  const result = compareShenlunEssayAnswer({
    answer: "文化创新赋能新质生产力，助力新征程。",
    model,
    keywords: ["文化创新/新质生产力", "新征程", "不存在"],
  });
  assert.deepEqual(
    result.keywords.map((item) => [item.keyword, item.hit]),
    [
      ["文化创新", true],
      ["新质生产力", true],
      ["新征程", true],
      ["不存在", false],
    ],
  );
});

test("多段骨架分别给覆盖率与命中数", () => {
  const model = [
    { role: "开头", text: "惟创新者进，惟创新者强，惟创新者胜。" },
    { role: "分论点1", text: "以资源活化固本，让文化创新“有根可依”。" },
    { role: "结尾", text: "文化创新创造，一头连着中华文明根脉，一头连着中国式现代化未来。" },
  ];
  const result = compareShenlunEssayAnswer({
    answer: "惟创新者进，惟创新者强，惟创新者胜。以资源活化固本。",
    model,
  });
  assert.equal(result.roles.length, 3);
  assert.equal(result.roles[0]?.coverage, 1);
  assert.ok((result.roles[1]?.coverage ?? 0) > 0);
  assert.equal(result.roles[2]?.coverage, 0);
  assert.ok(result.coverage > 0 && result.coverage < 1);
});
