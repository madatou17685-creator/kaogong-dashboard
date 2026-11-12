import test from "node:test";
import assert from "node:assert/strict";
import {
  SHENLUN_ESSAY_CROSS_EXAMPLES,
  SHENLUN_ESSAY_DRILLS,
  SHENLUN_ESSAY_ROLE_KEYS,
  SHENLUN_ESSAY_SKELETON_OPTIONS,
  SHENLUN_ESSAY_THEME_TYPES,
  checkShenlunEssayStep1,
  checkShenlunEssayStep2,
  checkShenlunEssayStep3,
  findShenlunEssayDrill,
  shenlunEssayDrillByYear,
  shenlunEssayModelRows,
  shenlunEssaySkeletonIndex,
  shenlunEssayThemeIndex,
  type ShenlunEssayRoleKey,
} from "./shenlun-essay-drills.ts";
import {
  readShenlunBankManifest,
  readShenlunBankQuestion,
} from "./shenlun-bank-io.ts";
import { SHENLUN_SENTENCES } from "./shenlun-sentences.ts";
import { shenlunTemplateIdForThemeType } from "./shenlun-templates.ts";

const manifest = readShenlunBankManifest();

function essayQuestionKeys(): string[] {
  assert.ok(manifest.data, manifest.error ?? "题库 manifest 未构建");
  return manifest.data.questions
    .filter(
      (question) =>
        question.province === "jiangsu-a" &&
        question.questionType === "综合写作",
    )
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

test("题干切块与题库 prompt 逐字一致，角色索引合法", () => {
  for (const drill of SHENLUN_ESSAY_DRILLS) {
    const [paperId, questionId] = drill.questionKey.split("/");
    assert.ok(paperId && questionId);
    const result = readShenlunBankQuestion(paperId, questionId);
    assert.ok(result.data, result.error ?? `${drill.questionKey} 读取失败`);
    assert.equal(
      drill.chunks.map((chunk) => chunk.text).join(""),
      result.data.question.prompt,
      `${drill.year} chunks 拼不回题干`,
    );
    assert.ok(
      drill.chunks.some((chunk) => chunk.role === "material"),
      `${drill.year} 缺材料范围`,
    );
    assert.ok(
      drill.chunks.some((chunk) => chunk.role === "topic"),
      `${drill.year} 缺主题词`,
    );
    assert.ok(
      drill.chunks.some((chunk) => chunk.role === "task"),
      `${drill.year} 缺写作任务`,
    );
    for (const chunk of drill.chunks) {
      assert.ok(chunk.text.length > 0, `${drill.year} 有空 chunk`);
      if (chunk.role !== null) {
        assert.ok(
          SHENLUN_ESSAY_ROLE_KEYS.includes(chunk.role),
          `${drill.year} 角色非法：${chunk.role}`,
        );
      }
    }
  }
});

test("三步答案：主题类型、骨架、文体可判定", () => {
  for (const drill of SHENLUN_ESSAY_DRILLS) {
    const themeIndex = shenlunEssayThemeIndex(drill.themeType);
    assert.ok(themeIndex >= 0, `${drill.year} 主题类型不在选项里`);
    assert.equal(checkShenlunEssayStep1(drill, themeIndex), true);
    assert.equal(
      checkShenlunEssayStep1(drill, (themeIndex + 1) % SHENLUN_ESSAY_THEME_TYPES.length),
      false,
    );
    const skeletonIndex = shenlunEssaySkeletonIndex(drill.themeType);
    assert.ok(
      skeletonIndex >= 0 && skeletonIndex < SHENLUN_ESSAY_SKELETON_OPTIONS.length,
      `${drill.year} 骨架下标越界`,
    );
    assert.equal(checkShenlunEssayStep3(drill, skeletonIndex), true);
    assert.ok(
      shenlunTemplateIdForThemeType(drill.themeType),
      `${drill.year} 没有对应模板`,
    );
    assert.ok(drill.genreReason.trim().length > 0);
  }
  assert.equal(
    SHENLUN_ESSAY_DRILLS.find((drill) => drill.year === 2022)?.genre,
    "策论文",
  );
});

test("开头 / 结尾骨架句锚定 q4-r2 范文", () => {
  for (const drill of SHENLUN_ESSAY_DRILLS) {
    const [paperId, questionId] = drill.questionKey.split("/");
    assert.ok(paperId && questionId);
    const result = readShenlunBankQuestion(paperId, questionId);
    assert.ok(result.data, result.error ?? `${drill.questionKey} 读取失败`);
    const reference = result.data.question.references.find(
      (item) => item.referenceId === drill.referenceId,
    );
    assert.ok(reference, `${drill.questionKey} 缺参考 ${drill.referenceId}`);
    assert.ok(
      reference.answerText.includes(drill.opening.quote),
      `${drill.year} 开头锚点未命中：${drill.opening.quote}`,
    );
    assert.ok(
      reference.answerText.includes(drill.ending.quote),
      `${drill.year} 结尾锚点未命中：${drill.ending.quote}`,
    );
    assert.ok(drill.opening.text.trim().length > 0);
    assert.ok(drill.ending.text.trim().length > 0);
  }
});

test("本题句 id 全部存在且每题至少 4 条", () => {
  const ids = new Set(SHENLUN_SENTENCES.map((sentence) => sentence.id));
  for (const drill of SHENLUN_ESSAY_DRILLS) {
    assert.ok(drill.phraseIds.length >= 4, `${drill.year} 本题句不足 4 条`);
    assert.equal(
      new Set(drill.phraseIds).size,
      drill.phraseIds.length,
      `${drill.year} 本题句有重复`,
    );
    for (const id of drill.phraseIds) {
      assert.ok(ids.has(id), `${drill.year} 引用不存在的句 ${id}`);
    }
  }
});

test("圈题干参考答案可复现，错圈有反馈", () => {
  for (const drill of SHENLUN_ESSAY_DRILLS) {
    const reference: Partial<Record<ShenlunEssayRoleKey, number[]>> = {};
    for (const key of SHENLUN_ESSAY_ROLE_KEYS) {
      reference[key] = drill.chunks.reduce<number[]>((indices, chunk, index) => {
        if (chunk.role === key) indices.push(index);
        return indices;
      }, []);
    }
    const correct = checkShenlunEssayStep2(drill, reference);
    assert.equal(correct.correct, true, `${drill.year} 参考答案判错`);
    assert.equal(
      correct.chunkResults.every((item) => item.correct),
      true,
    );

    const topicIndex = drill.chunks.findIndex((chunk) => chunk.role === "topic");
    if (topicIndex >= 0) {
      const wrong = {
        ...reference,
        topic: (reference.topic ?? []).filter((index) => index !== topicIndex),
        task: [...(reference.task ?? []), topicIndex],
      };
      const checked = checkShenlunEssayStep2(drill, wrong);
      assert.equal(checked.correct, false, `${drill.year} 错圈未判错`);
      assert.equal(
        checked.chunkResults[topicIndex]?.correct,
        false,
      );
    }
  }
});

test("6 段骨架顺序固定且非空", () => {
  for (const drill of SHENLUN_ESSAY_DRILLS) {
    const rows = shenlunEssayModelRows(drill);
    assert.deepEqual(
      rows.map((row) => row.role),
      ["开头", "总论点", "分论点1", "分论点2", "分论点3", "结尾"],
    );
    for (const row of rows) {
      assert.ok(row.text.trim().length > 0, `${drill.year} ${row.role} 为空`);
    }
  }
});
