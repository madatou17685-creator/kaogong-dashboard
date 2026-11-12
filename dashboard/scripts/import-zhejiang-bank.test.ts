import test from "node:test";
import assert from "node:assert/strict";
import {
  crossCheckMaterialRange,
  extractParagraphs,
  extractPromptMaterialOrdinals,
  flattenRichText,
  mapMaterialOrdinals,
  normalizeInline,
  parseWordLimit,
  splitPromptAndRequirements,
  splitReferenceAnswer,
} from "./import-zhejiang-bank.ts";

function txt(value: string, children: unknown[] = []): unknown {
  return { name: "txt", value, children };
}

function paragraph(children: unknown[]): unknown {
  return { name: "p", value: "", children };
}

function doc(children: unknown[]): string {
  return JSON.stringify({ name: "doc", value: "", children });
}

test("flattenRichText：递归拍平 b/u/color，img 只计数", () => {
  const ast = paragraph([
    { name: "b", value: "", children: [txt("加粗")] },
    { name: "u", value: "", children: [{ name: "u", value: "", children: [txt("下划线")] }] },
    { name: "color", value: "red", children: [txt("彩色")] },
    { name: "img", value: "https://example.test/a.png", children: [] },
    txt("结尾"),
  ]);
  const flat = flattenRichText(ast);
  assert.equal(flat.text, "加粗下划线彩色结尾");
  assert.equal(flat.images, 1);
});

test("extractParagraphs：按 p 切段，保留标点，img 计数含 p 之外", () => {
  const content = doc([
    paragraph([txt("第一段，标点：不变。")]),
    { name: "table", value: "", children: [txt("非段落")] },
    { name: "img", value: "doc-level", children: [] },
    paragraph([
      txt("第二段"),
      { name: "img", value: "x", children: [] },
      txt("继续。"),
    ]),
  ]);
  const result = extractParagraphs(content);
  assert.deepEqual(result.paragraphs, ["第一段，标点：不变。", "第二段继续。"]);
  assert.equal(result.images, 2);
});

test("normalizeInline：只把 NBSP 换成空格，不做全半角或标点转换", () => {
  const input = "\u00a0\u00a0“引号”、（括号）！\u00a0";
  assert.equal(normalizeInline(input), "“引号”、（括号）！");
  assert.equal(normalizeInline("ＡＢＣ１２３"), "ＡＢＣ１２３");
});

test("parseWordLimit：不超过 / ~ 区间 / - 区间", () => {
  assert.deepEqual(parseWordLimit(["字数不超过350字。"]), {
    min: null,
    max: 350,
    label: "不超过350字",
  });
  assert.deepEqual(parseWordLimit(["字数1000~1200字。"]), {
    min: 1000,
    max: 1200,
    label: "1000~1200字",
  });
  assert.deepEqual(parseWordLimit(["字数1000-1200字。"]), {
    min: 1000,
    max: 1200,
    label: "1000-1200字",
  });
  assert.throws(() => parseWordLimit(["篇幅适中。"]), /无法从作答要求解析字数/u);
});

test("splitPromptAndRequirements：切出题干与要求，去掉序号", () => {
  const content = doc([
    paragraph([txt("根据资料3，写一份简报。（20分）")]),
    paragraph([txt("要求：")]),
    paragraph([txt("（1）内容全面；")]),
    paragraph([txt("（2）字数不超过350字。")]),
  ]);
  const result = splitPromptAndRequirements(content);
  assert.equal(result.prompt, "根据资料3，写一份简报。（20分）");
  assert.deepEqual(result.requirements, ["内容全面；", "字数不超过350字。"]);
  assert.throws(
    () => splitPromptAndRequirements(doc([paragraph([txt("没有要求段")])])),
    /找不到「要求」段/u,
  );
});

test("materialIndexes → mN：按 id 映射并升序，重复/未知 id 失败", () => {
  const materials = [{ id: 101 }, { id: 102 }, { id: 103 }];
  assert.deepEqual(mapMaterialOrdinals([103, 101], materials), ["m1", "m3"]);
  assert.throws(() => mapMaterialOrdinals([999], materials), /未知材料 id/u);
  assert.throws(() => mapMaterialOrdinals([101, 101], materials), /重复材料/u);
});

test("题干资料范围与 materialIds 交叉校验", () => {
  assert.deepEqual(extractPromptMaterialOrdinals("根据资料3，写简报"), [3]);
  assert.deepEqual(extractPromptMaterialOrdinals("结合资料7、8、9，谈谈理解"), [
    7, 8, 9,
  ]);
  assert.deepEqual(extractPromptMaterialOrdinals("资料3、资料4的相关报道"), [3, 4]);
  assert.deepEqual(extractPromptMaterialOrdinals("结合给定资料，自选角度"), []);
  crossCheckMaterialRange("根据资料3，写简报", ["m3"]);
  assert.throws(
    () => crossCheckMaterialRange("根据资料3，写简报", ["m2"]),
    /不一致/u,
  );
});

test("splitReferenceAnswer：小题正文与参考答案说明分开", () => {
  const content = doc([
    paragraph([txt("答案第一段。")]),
    paragraph([txt("答案第二段。")]),
    paragraph([txt("参考答案说明：本条只做说明。")]),
    paragraph([txt("")]),
  ]);
  const result = splitReferenceAnswer(content);
  assert.deepEqual(result.answers, [
    { label: null, paragraphs: ["答案第一段。", "答案第二段。"] },
  ]);
  assert.equal(result.answerNote, "参考答案说明：本条只做说明。");
});

test("splitReferenceAnswer：大作文截掉文章分析", () => {
  const content = doc([
    paragraph([txt("标题")]),
    paragraph([txt("正文第一段。")]),
    paragraph([txt("正文第二段。")]),
    paragraph([txt("文章分析")]),
    paragraph([txt("【标题的优点：……】")]),
  ]);
  const result = splitReferenceAnswer(content);
  assert.deepEqual(result.answers, [
    { label: null, paragraphs: ["标题", "正文第一段。", "正文第二段。"] },
  ]);
  assert.equal(result.answerNote, null);
});

test("splitReferenceAnswer：参考答案一/二拆分并排除签名档", () => {
  const content = doc([
    paragraph([txt("参考答案一")]),
    paragraph([txt("标题一")]),
    paragraph([txt("正文一。")]),
    paragraph([txt("文章分析")]),
    paragraph([txt("分析一。")]),
    paragraph([txt("")]),
    paragraph([txt("参考答案二")]),
    paragraph([txt("标题二")]),
    paragraph([txt("正文二。")]),
    paragraph([txt("张小龙 2026年11月1日晨于沱江河畔")]),
  ]);
  const result = splitReferenceAnswer(content);
  assert.equal(result.answers.length, 2);
  assert.deepEqual(result.answers[0], {
    label: "参考答案一",
    paragraphs: ["标题一", "正文一。"],
  });
  assert.deepEqual(result.answers[1], {
    label: "参考答案二",
    paragraphs: ["标题二", "正文二。"],
  });
  assert.equal(result.answerNote, null);
});
