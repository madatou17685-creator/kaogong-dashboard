import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeCompressionOpportunities } from "./shenlun-compression-coach.ts";

describe("shenlun-compression-coach (Leap #2)", () => {
  it("detects water words, lexicon replacement opportunities, and verbatim copies with non-double-counted savings", () => {
    const corpus =
      "当地通过利用大数据平台和物联网设备每天二十四小时实时盯着现场情况，不管哪个环节出了安全风险都能立刻发出警报通知管理人员处理。";
    const draft =
      "随着进一步大力推进工作，广大人民群众满意度提升。商业银行专门给搞科技研发的小微公司设计了合适的贷款产品，解决研发前期缺钱难题。当地通过利用大数据平台和物联网设备每天二十四小时实时盯着现场情况，不管哪个环节出了安全风险都能立刻发出警报通知管理人员处理。";

    const report = analyzeCompressionOpportunities({
      answerText: draft,
      materialCorpus: corpus,
      wordLimitMax: 100,
    });

    assert.ok(report.waterCount >= 3);
    assert.ok(report.lexiconCount >= 1);
    assert.ok(report.verbatimCount >= 1);
    assert.ok(report.totalEstimatedSavedCells >= 20);
    assert.ok(report.items.some((i) => i.kind === "water" && i.replacement === "群众"));
    assert.ok(report.items.some((i) => i.kind === "lexicon" && i.replacement));
    assert.ok(
      report.items.some(
        (i) =>
          i.kind === "verbatim" &&
          draft.slice(i.start, i.end).includes("大数据平台"),
      ),
    );
  });

  it("handles empty text cleanly", () => {
    const report = analyzeCompressionOpportunities({
      answerText: "",
      wordLimitMax: 200,
    });
    assert.equal(report.items.length, 0);
    assert.equal(report.totalEstimatedSavedCells, 0);
    assert.equal(report.canReturnWithinRedLine, false);
  });
});
