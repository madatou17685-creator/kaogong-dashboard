import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SHENLUN_PHRASE_CONVERSIONS } from "@kg/tutorial/shenlun-expressions";
import { analyzeCompressionOpportunities } from "./shenlun-compression-coach.ts";

describe("shenlun-compression-coach (Leap #2)", () => {
  it("default pre-submit mode NEVER leaks SHENLUN_PHRASE_CONVERSIONS phrases or exam provenance tags", () => {
    const corpus =
      "当地通过利用大数据平台和物联网设备每天二十四小时实时盯着现场情况，不管哪个环节出了安全风险都能立刻发出警报通知管理人员处理。";
    // 包含多条会命中 SHENLUN_PHRASE_CONVERSIONS（含题源年份/考区标签）的口语描述
    const draft = [
      "随着进一步大力推进工作，广大人民群众满意度提升。",
      "商业银行专门给搞科技研发的小微公司设计了合适的贷款产品，解决研发前期缺钱难题。",
      "把制造工厂和生产性服务业结合在一起发展，通过数字化沉浸式体验让传统文化活起来吸引年轻人打卡消费。",
      "当地通过利用大数据平台和物联网设备每天二十四小时实时盯着现场情况，不管哪个环节出了安全风险都能立刻发出警报通知管理人员处理。",
    ].join("");

    const report = analyzeCompressionOpportunities({
      answerText: draft,
      materialCorpus: corpus,
      wordLimitMax: 100,
    });

    assert.ok(report.waterCount >= 3);
    assert.equal(report.lexiconCount, 0, "默认未交卷模式不得输出任何规范词剧透项");
    assert.ok(report.verbatimCount >= 1);
    assert.ok(report.totalEstimatedSavedCells >= 20);
    assert.ok(report.items.some((i) => i.kind === "water" && i.replacement === "群众"));
    assert.ok(!report.items.some((i) => i.kind === "lexicon"));
    assert.ok(
      report.items.some(
        (i) =>
          i.kind === "verbatim" &&
          draft.slice(i.start, i.end).includes("大数据平台"),
      ),
    );

    const serialized = JSON.stringify(report.items);
    assert.doesNotMatch(
      serialized,
      /20\d\d\s*(?:广东|江苏|浙江)|(?:广东|江苏|浙江)\s*20\d\d|Q\d/u,
      "默认未交卷模式不得泄露题源年份或题号标签",
    );
    for (const conv of SHENLUN_PHRASE_CONVERSIONS) {
      const formal = conv.formal.replace(/[（(][^）)]*[）)]/gu, "").trim();
      if (formal.length >= 8) {
        assert.ok(
          !serialized.includes(formal),
          `默认未交卷模式不应剧透规范词条 ${conv.id}: ${formal}`,
        );
      }
    }
  });

  it("supports explicit allowPhraseUpgrade=true for post-submit revision without leaking exam year tags", () => {
    const draft =
      "随着进一步大力推进工作，广大人民群众满意度提升。商业银行专门给搞科技研发的小微公司设计了合适的贷款产品，解决研发前期缺钱难题。";

    const report = analyzeCompressionOpportunities({
      answerText: draft,
      wordLimitMax: 60,
      allowPhraseUpgrade: true,
    });

    assert.ok(report.waterCount >= 3);
    assert.ok(report.lexiconCount >= 1);
    assert.ok(report.items.some((i) => i.kind === "lexicon" && i.replacement));
    const serialized = JSON.stringify(report.items);
    assert.doesNotMatch(
      serialized,
      /20\d\d\s*(?:广东|江苏|浙江)|(?:广东|江苏|浙江)\s*20\d\d|Q\d/u,
    );
  });

  it("handles empty text cleanly", () => {
    const report = analyzeCompressionOpportunities({
      answerText: "",
      wordLimitMax: 200,
    });
    assert.equal(report.items.length, 0);
    assert.equal(report.structureCount, 0);
    assert.equal(report.totalEstimatedSavedCells, 0);
    assert.equal(report.canReturnWithinRedLine, false);
  });
});
