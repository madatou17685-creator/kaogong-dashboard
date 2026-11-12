import test from "node:test";
import assert from "node:assert/strict";
import { formatReportSample } from "./score-provenance.ts";

test("score provenance: 当前报告样本按千分位渲染", () => {
  assert.equal(
    formatReportSample({
      exerciseCount: 225,
      answerCount: 3230,
      correctCount: 2305,
    }),
    "225 场 / 3,230 题 / 2,305 对",
  );
});

test("score provenance: 全部缺失显示「报告未提供 n」，不补 0", () => {
  const text = formatReportSample({
    exerciseCount: null,
    answerCount: null,
    correctCount: null,
  });
  assert.equal(text, "报告未提供 n");
  assert.doesNotMatch(text, /0 场|0 题|0 对/);
});

test("score provenance: 任一列缺失也不显示部分 0", () => {
  assert.equal(
    formatReportSample({
      exerciseCount: 225,
      answerCount: null,
      correctCount: 2305,
    }),
    "报告未提供 n",
  );
});
