import test from "node:test";
import assert from "node:assert/strict";
import {
  SHENLUN_ESSAY_CROSS_EXAMPLES,
  SHENLUN_ESSAY_DRILLS,
  SHENLUN_ESSAY_THEME_TYPES,
  findShenlunEssayDrill,
  shenlunEssayDrillByYear,
} from "./shenlun-essay-drills.ts";
import {
  readShenlunBankManifest,
  readShenlunBankQuestion,
} from "./shenlun-bank-io.ts";

const manifest = readShenlunBankManifest();

function essayQuestionKeys(): string[] {
  assert.ok(manifest.data, manifest.error ?? "题库 manifest 未构建");
  return manifest.data.questions
    .filter((question) => question.questionType === "综合写作")
    .map((question) => question.questionKey)
    .sort();
}

test("6 道江苏 A 大作文各有 1 条提纲训练", () => {
  const keys = essayQuestionKeys();
  assert.equal(keys.length, 6);
  assert.deepEqual(
    SHENLUN_ESSAY_DRILLS.map((drill) => drill.questionKey).sort(),
    keys,
  );
  assert.equal(new Set(SHENLUN_ESSAY_DRILLS.map((drill) => drill.drillId)).size, 6);
  assert.equal(new Set(SHENLUN_ESSAY_DRILLS.map((drill) => drill.year)).size, 6);
});

test("训练元数据：主题类型合法、关键词非空、5 条自检", () => {
  for (const drill of SHENLUN_ESSAY_DRILLS) {
    assert.ok(
      SHENLUN_ESSAY_THEME_TYPES.includes(drill.themeType),
      `${drill.year} 主题类型非法：${drill.themeType}`,
    );
    assert.ok(drill.keywords.a.trim().length > 0, `${drill.year} 缺关键词 A`);
    assert.ok(drill.referenceTitle.trim().length > 0);
    assert.ok(drill.referenceThesis.trim().length > 0);
    assert.equal(drill.referencePoints.length, 3);
    assert.equal(drill.checks.length, 5);
    for (const point of drill.referencePoints) {
      assert.ok(point.text.trim().length > 0);
      assert.ok(point.quote.trim().length > 0);
    }
  }
});

test("参考提纲逐条锚定题库袁东版范文", () => {
  for (const drill of SHENLUN_ESSAY_DRILLS) {
    const [paperId, questionId] = drill.questionKey.split("/");
    assert.ok(paperId && questionId);
    const result = readShenlunBankQuestion(paperId, questionId);
    assert.ok(result.data, result.error ?? `${drill.questionKey} 读取失败`);
    const question = result.data;
    assert.equal(question.year, drill.year);
    const reference = question.question.references.find(
      (item) => item.referenceId === drill.referenceId,
    );
    assert.ok(
      reference,
      `${drill.questionKey} 缺少参考 ${drill.referenceId}`,
    );
    const lines = reference.answerText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    assert.equal(
      lines[0],
      drill.referenceTitle,
      `${drill.year} 参考标题与题库范文首行不一致`,
    );
    for (const point of drill.referencePoints) {
      assert.ok(
        reference.answerText.includes(point.quote),
        `${drill.year} 分论点锚点未在范文中找到：${point.quote}`,
      );
    }
  }
});

test("按 questionKey / 年份都能定位训练", () => {
  for (const drill of SHENLUN_ESSAY_DRILLS) {
    assert.equal(findShenlunEssayDrill(drill.questionKey)?.drillId, drill.drillId);
    assert.equal(shenlunEssayDrillByYear(drill.year)?.drillId, drill.drillId);
  }
  assert.equal(findShenlunEssayDrill("jiangsu-a-2025/q1"), null);
  assert.equal(shenlunEssayDrillByYear(1999), null);
});

test("3 道跨省例题单独标注「非江苏 A」且不入题库统计", () => {
  assert.equal(SHENLUN_ESSAY_CROSS_EXAMPLES.length, 3);
  assert.equal(
    new Set(SHENLUN_ESSAY_CROSS_EXAMPLES.map((example) => example.id)).size,
    3,
  );
  for (const example of SHENLUN_ESSAY_CROSS_EXAMPLES) {
    assert.ok(example.sourceNote.includes("非江苏 A"));
    assert.ok(example.prompt.trim().length > 0);
    assert.ok(example.title.trim().length > 0);
    assert.ok(example.thesis.trim().length > 0);
    assert.equal(example.points.length, 3);
    assert.ok(
      SHENLUN_ESSAY_THEME_TYPES.includes(example.themeType),
      `${example.id} 主题类型非法`,
    );
  }
});
