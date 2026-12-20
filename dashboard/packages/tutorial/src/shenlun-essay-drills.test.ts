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
  shenlunEssayDrillsByProvince,
  shenlunEssayModelRows,
  shenlunEssayReferenceSourceLabel,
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

function essayQuestionKeys(province: "jiangsu-a" | "zhejiang-a" | "guangdong"): string[] {
  assert.ok(manifest.data, manifest.error ?? "题库 manifest 未构建");
  return manifest.data.questions
    .filter(
      (question) =>
        question.province === province &&
        question.questionType === "综合写作",
    )
    .map((question) => question.questionKey)
    .sort();
}

test("江苏 6 道 Q4 / 浙江 5 道 Q3 / 广东 6 道 Q3，drillId 与 questionKey 全库唯一", () => {
  const jiangsuKeys = essayQuestionKeys("jiangsu-a");
  const zhejiangKeys = essayQuestionKeys("zhejiang-a");
  const guangdongKeys = essayQuestionKeys("guangdong");
  assert.equal(jiangsuKeys.length, 6);
  assert.equal(zhejiangKeys.length, 5);
  assert.equal(guangdongKeys.length, 6);
  assert.deepEqual(
    shenlunEssayDrillsByProvince("jiangsu-a")
      .map((drill) => drill.questionKey)
      .sort(),
    jiangsuKeys,
  );
  assert.deepEqual(
    shenlunEssayDrillsByProvince("zhejiang-a")
      .map((drill) => drill.questionKey)
      .sort(),
    zhejiangKeys,
  );
  assert.deepEqual(
    shenlunEssayDrillsByProvince("guangdong")
      .map((drill) => drill.questionKey)
      .sort(),
    guangdongKeys,
  );
  assert.equal(new Set(SHENLUN_ESSAY_DRILLS.map((drill) => drill.drillId)).size, 17);
  assert.equal(
    new Set(SHENLUN_ESSAY_DRILLS.map((drill) => drill.questionKey)).size,
    17,
  );
  assert.deepEqual(
    [...new Set(SHENLUN_ESSAY_DRILLS.map((drill) => drill.province))].sort(),
    ["guangdong", "jiangsu-a", "zhejiang-a"],
  );
  for (const drill of shenlunEssayDrillsByProvince("zhejiang-a")) {
    assert.equal(
      drill.questionKey.split("/")[1],
      "q3",
      `${drill.drillId} 必须引用 Q3`,
    );
    assert.match(drill.drillId, /^zj-/u);
    assert.equal(shenlunEssayReferenceSourceLabel(drill.province), "粉笔参考答案");
  }
  for (const drill of shenlunEssayDrillsByProvince("guangdong")) {
    assert.equal(
      drill.questionKey.split("/")[1],
      "q3",
      `${drill.drillId} 必须引用 Q3`,
    );
    assert.match(drill.drillId, /^gd-(?:ss|xz)-/u);
    assert.equal(shenlunEssayReferenceSourceLabel(drill.province), "袁东版范文");
  }
  assert.equal(shenlunEssayReferenceSourceLabel("jiangsu-a"), "袁东版范文");
});

test("训练元数据：主题类型合法、关键词非空、5 条自检", () => {
  for (const drill of SHENLUN_ESSAY_DRILLS) {
    assert.ok(
      SHENLUN_ESSAY_THEME_TYPES.includes(drill.themeType),
      `${drill.drillId} 主题类型非法：${drill.themeType}`,
    );
    assert.ok(drill.keywords.a.trim().length > 0, `${drill.drillId} 缺关键词 A`);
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

test("参考提纲逐条锚定本题参考答案", () => {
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
      `${drill.drillId} 参考标题与题库参考答案首行不一致`,
    );
    for (const point of drill.referencePoints) {
      assert.ok(
        reference.answerText.includes(point.quote),
        `${drill.drillId} 分论点锚点未在参考答案中找到：${point.quote}`,
      );
    }
    for (const extraPoint of drill.extraReferencePoints ?? []) {
      assert.ok(
        extraPoint.text.trim().length > 0 && extraPoint.quote.trim().length > 0,
        `${drill.drillId} extraReferencePoints 存在空字段`,
      );
      assert.ok(
        reference.answerText.includes(extraPoint.quote),
        `${drill.drillId} 补充论点锚点未在参考答案中找到：${extraPoint.quote}`,
      );
    }
    const note = question.answerNote ?? "";
    assert.equal(
      /^袁东版范文[（(]\d+字[)）]$/mu.test(note),
      false,
      `${drill.drillId} answerNote 不应残留孤立“袁东版范文（xxxx字）”标题行`,
    );
    assert.equal(
      note.includes("**"),
      false,
      `${drill.drillId} answerNote 不应含未渲染的 ** 星号`,
    );
    if (note.includes("主题类型：单主题")) {
      assert.ok(
        drill.themeType === "单主题" || drill.themeType === "单主题多维度",
        `${drill.drillId} themeType=${drill.themeType} 与 answerNote“主题类型：单主题”矛盾`,
      );
    }
  }
});

test("按 questionKey / 年份 + 省份定位，同年不混省", () => {
  for (const drill of SHENLUN_ESSAY_DRILLS) {
    assert.equal(findShenlunEssayDrill(drill.questionKey)?.drillId, drill.drillId);
    if (drill.province === "guangdong") {
      const byYear = shenlunEssayDrillByYear(drill.year, drill.province);
      assert.equal(byYear?.province, "guangdong");
      assert.equal(byYear?.year, drill.year);
    } else {
      assert.equal(
        shenlunEssayDrillByYear(drill.year, drill.province)?.drillId,
        drill.drillId,
      );
    }
  }
  assert.equal(findShenlunEssayDrill("jiangsu-a-2025/q1"), null);
  assert.equal(shenlunEssayDrillByYear(1999, "jiangsu-a"), null);
  assert.equal(
    shenlunEssayDrillByYear(2025, "jiangsu-a")?.questionKey,
    "jiangsu-a-2025/q4",
  );
  assert.equal(
    shenlunEssayDrillByYear(2025, "zhejiang-a")?.questionKey,
    "zhejiang-a-2025/q3",
  );
  assert.equal(shenlunEssayDrillByYear(2022, "zhejiang-a"), null);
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
    SHENLUN_ESSAY_DRILLS.find(
      (drill) => drill.province === "jiangsu-a" && drill.year === 2022,
    )?.genre,
    "策论文",
  );
});

test("开头 / 结尾骨架句锚定本题参考答案", () => {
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

test("17 道大作文全部具备主体段解剖、多角度替代提纲、有效材料锚点与病段对照", () => {
  for (const drill of SHENLUN_ESSAY_DRILLS) {
    assert.ok(drill.bodyParagraphAnatomy, `${drill.drillId} 缺主体段解剖`);
    assert.ok(drill.bodyParagraphAnatomy.layers.length >= 3);
    assert.ok(
      drill.alternativeAngles && drill.alternativeAngles.length >= 2,
      `${drill.drillId} 替代提纲不足 2 套`,
    );
    assert.ok(
      drill.materialAnchors && drill.materialAnchors.length >= 3,
      `${drill.drillId} 材料锚点不足 3 处`,
    );
    assert.ok(drill.flawComparison, `${drill.drillId} 缺病段对照`);

    const [paperId, questionId] = drill.questionKey.split("/");
    const result = readShenlunBankQuestion(paperId!, questionId!);
    assert.ok(result.data, `${drill.questionKey} 读取失败`);
    const validParaSet = new Set(
      result.data.materials.flatMap((m) =>
        m.paragraphs.map((p) => `${m.materialId}:${p.paragraphId}`),
      ),
    );
    for (const anc of drill.materialAnchors) {
      assert.ok(
        validParaSet.has(`${anc.materialId}:${anc.paragraphId}`),
        `${drill.drillId} 材料锚点 ${anc.materialId}:${anc.paragraphId} 在真题材料中不存在`,
      );
    }
  }
});
