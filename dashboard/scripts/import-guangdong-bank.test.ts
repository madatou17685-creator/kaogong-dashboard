import test from "node:test";
import assert from "node:assert/strict";
import {
  extractHtmlParagraphs,
  parseWordDocumentXml,
  parseWordLimit,
  splitFenbiReferenceAnswer,
  splitPromptAndRequirements,
} from "./import-guangdong-bank.ts";

test("extractHtmlParagraphs 解码实体、忽略 img 且不引入多余空格", () => {
  const html =
    '<p><b>请根据材料</b>2<b>，概括&ldquo;绿色&rdquo;做法。</b></p><p><img src="x.png"/></p><p>要求：不超过200字。</p>';
  const { paragraphs, images } = extractHtmlParagraphs(html);
  assert.equal(images, 1);
  assert.deepEqual(paragraphs, [
    "请根据材料2，概括“绿色”做法。",
    "要求：不超过200字。",
  ]);
});

test("splitPromptAndRequirements 与 parseWordLimit 覆盖广东三类字数要求", () => {
  const q1 = splitPromptAndRequirements(
    "<p>概括主要做法。（20分）</p><p>要求：概括全面、准确，条理清晰。篇幅不超过200字。</p>",
  );
  assert.equal(parseWordLimit(q1.requirements).max, 200);

  const q3Xz = splitPromptAndRequirements(
    "<p>撰写议论文。（50分）</p><p>要求：（1）紧扣主题；（2）篇幅在800-1000字。</p>",
  );
  assert.deepEqual(parseWordLimit(q3Xz.requirements), {
    min: 800,
    max: 1000,
    label: "800-1000字",
  });

  const q3Ss = splitPromptAndRequirements(
    "<p>撰写议论文。（50分）</p><p>要求：（1）紧扣主题；（2）篇幅1000字左右。</p>",
  );
  assert.deepEqual(parseWordLimit(q3Ss.requirements), {
    min: null,
    max: null,
    label: "1000字左右",
  });
});

test("splitFenbiReferenceAnswer 切分多版参考答案并过滤文章分析与署名", () => {
  const html = [
    "<p>参考答案一</p>",
    "<p>答案一正文。</p>",
    "<p>参考答案说明：本答案分两部分。</p>",
    "<p>文章分析</p>",
    "<p>分析内容不应进入正文。</p>",
    "<p>参考答案二</p>",
    "<p>答案二正文。</p>",
    "<p>——张小龙</p>",
  ].join("");
  const split = splitFenbiReferenceAnswer(html);
  assert.equal(split.answers.length, 2);
  assert.deepEqual(split.answers[0]?.paragraphs, ["答案一正文。"]);
  assert.deepEqual(split.answers[1]?.paragraphs, ["答案二正文。"]);
  assert.equal(split.answerNote, "参考答案说明：本答案分两部分。");
});

test("parseWordDocumentXml 按文档序提取段落与表格", () => {
  const xml = `<?xml version="1.0"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p><w:r><w:t>第一题（20分）</w:t></w:r></w:p>
        <w:tbl>
          <w:tr><w:tc><w:p><w:r><w:t>维度</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>小马哥版</w:t></w:r></w:p></w:tc></w:tr>
        </w:tbl>
        <w:p><w:r><w:t>落点：示例说明。</w:t></w:r></w:p>
      </w:body>
    </w:document>`;
  const nodes = parseWordDocumentXml(xml);
  assert.equal(nodes.length, 3);
  assert.equal(nodes[0]?.text, "第一题（20分）");
  assert.deepEqual(nodes[1]?.rows, [["维度", "小马哥版"]]);
  assert.equal(nodes[2]?.text, "落点：示例说明。");
});
