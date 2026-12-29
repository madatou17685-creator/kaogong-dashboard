import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SHENLUN_ARSENAL_CARDS } from "@kg/tutorial/shenlun-arsenal";
import { rankArsenalCardsForContext } from "./shenlun-arsenal-matcher.ts";

describe("shenlun-arsenal-matcher Top 8 local stem ranking (Leap #5)", () => {
  it("ranks electricity/tech/green cases into Top 8 for Zhejiang electricity essay", () => {
    const res = rankArsenalCardsForContext(SHENLUN_ARSENAL_CARDS, {
      promptText: "围绕“电力自由与新质生产力”写一篇议论文，联系制造业降本增效与绿电转型。",
      materialText:
        "浙江推动特高压外电入浙与光伏绿电发展，助力人工智能算力中心与高端制造业实现绿色低碳高质量发展。",
      isEssay: true,
      topN: 8,
    });

    assert.equal(res.topCards.length, 8);
    assert.ok(res.matchedDomains.includes("科技创新"));
    assert.ok(res.matchedDomains.includes("生态绿色"));
    assert.ok(
      res.topCards.some(
        (m) =>
          m.card.category === "case-quote" ||
          m.card.category === "theory-effect",
      ),
    );
    assert.ok(res.topCards[0]!.score >= res.topCards[7]!.score);
    assert.ok(res.topCards[0]!.matchedTerms.length >= 1);
  });

  it("ranks phrase conversions and gongwen helpers first for small questions", () => {
    const res = rankArsenalCardsForContext(SHENLUN_ARSENAL_CARDS, {
      promptText: "根据材料撰写关于古树名木保护与人居环境整治的调研汇报主要内容。",
      materialText: "古树保护存在保护性破坏，环境整治刚清理完又反弹。",
      isEssay: false,
      topN: 8,
    });

    assert.ok(res.topCards.length >= 4);
    assert.ok(
      res.topCards.some(
        (m) =>
          m.card.id.includes("gd-09") ||
          m.card.id.includes("gd-08") ||
          m.card.domain === "基层治理",
      ),
    );
  });
});
