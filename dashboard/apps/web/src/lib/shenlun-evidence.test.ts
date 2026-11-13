import test from "node:test";
import assert from "node:assert/strict";
import {
  countShenlunQuoteLogicalChars,
  isShenlunQuoteInAnswer,
  normalizeShenlunQuoteText,
  resolveShenlunPointEvidence,
  shenlunEvidenceNeedsQuote,
  splitShenlunAnswerSentences,
} from "./shenlun-evidence.ts";

test("归一化：NFKC 全半角 + 去空白，但不去标点", () => {
  assert.equal(normalizeShenlunQuoteText("ＡＢ Ｃ"), "ABC");
  assert.equal(normalizeShenlunQuoteText("加强\t监管\n力度"), "加强监管力度");
  // NFKC 会把全角逗号折成半角，但不会删掉标点
  assert.equal(normalizeShenlunQuoteText("加强监管，落实责任。"), "加强监管,落实责任。");
  assert.equal(countShenlunQuoteLogicalChars("加强监管，落实责任。"), 10);
  assert.equal(countShenlunQuoteLogicalChars("   "), 0);
});

test("逐字校验：只容忍空白与全半角差异", () => {
  const answer = "一是加强监管力度。二是完善法规体系。";
  assert.equal(isShenlunQuoteInAnswer("一是加强监管力度。", answer), true);
  // 空白差异不算改写
  assert.equal(isShenlunQuoteInAnswer("一是 加强监管\n力度。", answer), true);
  // 换一种终止符不是「空白差异」，必须失败
  assert.equal(isShenlunQuoteInAnswer("一是加强监管力度．", answer), false);
  // 改一个字必须失败
  assert.equal(isShenlunQuoteInAnswer("一是加强监督力度。", answer), false);
  // 允许截取原句前缀：原句仍是原文切片
  assert.equal(isShenlunQuoteInAnswer("一是加强监管力度", answer), true);
  assert.equal(isShenlunQuoteInAnswer("", answer), false);
  assert.equal(isShenlunQuoteInAnswer("   ", answer), false);
});

test("切句：保留终止符、按原文顺序、过滤碎片、去重", () => {
  const sentences = splitShenlunAnswerSentences(
    "一是加强监管力度。三是？二是完善法规体系！四是补齐短板；\n五是建立工作台账。",
  );
  assert.deepEqual(sentences, [
    "一是加强监管力度。",
    "二是完善法规体系！",
    "四是补齐短板；",
    "五是建立工作台账。",
  ]);
  // 碎片（逻辑字符 < 4）不进入选列表
  assert.equal(sentences.includes("三是？"), false);
  // 重复句只留一次：绑定按文本，重复会让按钮无法区分
  assert.deepEqual(splitShenlunAnswerSentences("补齐短板。补齐短板。"), [
    "补齐短板。",
  ]);
  assert.deepEqual(splitShenlunAnswerSentences(""), []);
});

test("切句：长答案不丢句", () => {
  const sentences = Array.from(
    { length: 60 },
    (_, index) => `第${index + 1}项措施要求加强监管力度。`,
  );
  const answer = sentences.join("");
  const split = splitShenlunAnswerSentences(answer);
  assert.equal(split.length, 60);
  assert.equal(split[0], sentences[0]);
  assert.equal(split[59], sentences[59]);
  // 每句都必须能在本稿里逐字找到
  assert.equal(split.every((sentence) => answer.includes(sentence)), true);
});

test("证据状态：none / invalid / bound", () => {
  const answer = "一是加强监管力度。二是完善法规体系。";
  assert.deepEqual(resolveShenlunPointEvidence(undefined, answer), {
    state: "none",
    quote: null,
  });
  assert.deepEqual(resolveShenlunPointEvidence({}, answer), {
    state: "none",
    quote: null,
  });
  assert.deepEqual(resolveShenlunPointEvidence({ userQuote: "   " }, answer), {
    state: "none",
    quote: null,
  });
  assert.deepEqual(
    resolveShenlunPointEvidence({ userQuote: "一是加强监管力度。" }, answer),
    { state: "bound", quote: "一是加强监管力度。" },
  );
  const invalid = resolveShenlunPointEvidence(
    { userQuote: "一是加强监督力度。" },
    answer,
  );
  assert.equal(invalid.state, "invalid");
  // 校验失败仍返回原句，界面要提示重绑而不是静默丢弃
  assert.equal(invalid.quote, "一是加强监督力度。");
});

test("需要原句的状态只有 covered / partial", () => {
  assert.equal(shenlunEvidenceNeedsQuote("covered"), true);
  assert.equal(shenlunEvidenceNeedsQuote("partial"), true);
  assert.equal(shenlunEvidenceNeedsQuote("missed"), false);
  assert.equal(shenlunEvidenceNeedsQuote(null), false);
});
