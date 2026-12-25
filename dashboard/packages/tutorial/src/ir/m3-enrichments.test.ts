import assert from "node:assert/strict";
import test from "node:test";
import {
  PANDUAN_VISUAL_LABS,
  appendPanduanExtraQuestions,
} from "./panduan-enrichments.ts";
import {
  ZILIAOFENXI_VISUAL_LABS,
  appendZiliaofenxiExtraQuestions,
} from "./ziliaofenxi-enrichments.ts";
import {
  TUXING_M3_VISUAL_LABS,
  appendTuxingExtraQuestions,
} from "./tuxing-m3-enrichments.ts";

test("M3 Visual Labs（判断 4 + 资料 3 + 图推 1）挂载完整", () => {
  assert.equal(Object.keys(PANDUAN_VISUAL_LABS).length, 4);
  assert.equal(Object.keys(ZILIAOFENXI_VISUAL_LABS).length, 3);
  assert.equal(Object.keys(TUXING_M3_VISUAL_LABS).length, 1);
});

test("M3 资料分析 1.3 不再注入超纲题，且 4.4/7.1/7.4 实验室分别锁定 share-diff、avg-ratio 与 cagr 模式", () => {
  const qs = appendZiliaofenxiExtraQuestions("zlx-c1-p3", []);
  assert.equal(qs.length, 0);
  const lab44 = ZILIAOFENXI_VISUAL_LABS["zlx-c4-p4"];
  assert.ok(lab44);
  assert.equal((lab44.payload as { mode?: string }).mode, "share-diff");
  const lab71 = ZILIAOFENXI_VISUAL_LABS["zlx-c7-p1"];
  assert.ok(lab71);
  assert.equal((lab71.payload as { mode?: string }).mode, "avg-ratio");
  const lab74 = ZILIAOFENXI_VISUAL_LABS["zlx-c7-p4"];
  assert.ok(lab74);
  assert.equal((lab74.payload as { mode?: string }).mode, "cagr");
});

test("M3 图推 8 节原 0 题课节全部补齐方法判定微测题（零题节归零）", () => {
  const zeroIds = [
    "tuxing-c1-p0",
    "tuxing-c1-p1",
    "tuxing-c1-p2",
    "tuxing-c2-p1",
    "tuxing-c3-p1",
    "tuxing-c4-p1",
    "tuxing-c7-p1",
    "tuxing-c7-p2",
  ];
  for (const id of zeroIds) {
    const qs = appendTuxingExtraQuestions(id, []);
    assert.ok(qs.length >= 2, `${id} 应至少补 2 题`);
    for (const q of qs) {
      assert.equal(q.sourceTier, "handout-drill");
      assert.equal(q.isRealQuestion, false);
      assert.equal(q.options.length, 4);
      assert.ok(q.recognitionCategoryKey);
      assert.ok(q.hintTerms?.stem?.length);
      for (const t of q.hintTerms.stem) {
        assert.ok(
          typeof q.stem === "string" && q.stem.includes(t),
          `${q.id} hintTerm「${t}」不在题干内`,
        );
      }
    }
  }
});

test("M3 判断推理 c6-p8 增补考前综合微测题", () => {
  const qs = appendPanduanExtraQuestions("panduan-c6-p8", []);
  assert.equal(qs.length, 2);
  for (const q of qs) {
    assert.equal(q.sourceTier, "handout-drill");
    assert.equal(q.options.length, 4);
    assert.ok(q.recognitionCategoryKey);
  }
});
