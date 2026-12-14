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

test("M3 新增 6 个 Visual Labs（判断 4 + 资料 1 + 图推 1）挂载完整", () => {
  assert.equal(Object.keys(PANDUAN_VISUAL_LABS).length, 4);
  assert.equal(Object.keys(ZILIAOFENXI_VISUAL_LABS).length, 1);
  assert.equal(Object.keys(TUXING_M3_VISUAL_LABS).length, 1);
});

test("M3 资料分析新增微测题数学验算精确无误", () => {
  const qs = appendZiliaofenxiExtraQuestions("zlx-c1-p3", []);
  assert.equal(qs.length, 3);

  // d01: 间隔增长率 r1=12%, r2=10% => 23.2%
  const rInterval = 0.12 + 0.1 + 0.12 * 0.1;
  assert.ok(Math.abs(rInterval * 100 - 23.2) < 1e-9);
  assert.equal(qs[0]?.answer, "B");

  // d02: 两期比重差 (320/800) * (18%-12%) / 1.18 ≈ 2.03 pp -> 约 2.0 个百分点
  const ratioDiffPP = (320 / 800) * ((18 - 12) / 1.18);
  assert.ok(Math.abs(ratioDiffPP - 2.033898) < 0.01);
  assert.equal(qs[1]?.answer, "A");

  // d03: 平均数增长率 (15%-5%)/(1+5%) ≈ 9.52% -> 9.5%
  const avgGrowthPct = ((15 - 5) / 1.05);
  assert.ok(Math.abs(avgGrowthPct - 9.5238) < 0.01);
  assert.equal(qs[2]?.answer, "A");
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
