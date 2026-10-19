import test from "node:test";
import assert from "node:assert/strict";
import {
  buildKeypointAdvice,
  catchUpQuestions,
  formatAdvicePercent,
  type KeypointAdviceInput,
} from "./keypoint-advice.ts";

function input(overrides: Partial<KeypointAdviceInput>): KeypointAdviceInput {
  return {
    gap: 0.2,
    n: 12,
    correct: 5,
    rawAccuracy: 5 / 12,
    target: 0.65,
    q: 879,
    priorFrom: null,
    priorN: null,
    ...overrides,
  };
}

test("advice: gap<=0 优先于样本不足，返回达标", () => {
  const text = buildKeypointAdvice(input({ gap: 0, n: 3 }));
  assert.equal(text, "已达标，保持每周复训，把时间让给其他考点。");
});

test("advice: n<10 返回样本不足与 10 题基线", () => {
  const text = buildKeypointAdvice(
    input({ n: 6, correct: 2, rawAccuracy: 2 / 6, target: 0.7 }),
  );
  assert.equal(text, "样本不足（n=6），先做 10 题建立基线。");
});

test("advice: raw<=target 输出当前/目标与 20 题一组", () => {
  const text = buildKeypointAdvice(input({}));
  assert.equal(
    text,
    "当前 41.7%，低于目标 65%，以 20 题为一组，正确率稳定过 65% 再加量。",
  );
});

test("advice: raw==target 仍走低于目标分支", () => {
  const text = buildKeypointAdvice(
    input({ n: 10, correct: 8, rawAccuracy: 0.8, target: 0.8 }),
  );
  assert.match(text, /^当前 80%，低于目标 80%/);
});

test("advice: raw>target 且公式 k=0 时提示已高于目标", () => {
  const text = buildKeypointAdvice(
    input({ n: 16, correct: 14, rawAccuracy: 0.875, target: 0.85 }),
  );
  assert.equal(
    text,
    "原始正确率已高于目标 85%，缺口来自样本收缩；再补 10 题巩固，保持当前正确率。",
  );
});

test("advice: 先验来源追加在建议之后", () => {
  const text = buildKeypointAdvice(
    input({ priorFrom: "时事政治", priorN: 36 }),
  );
  assert.match(text, /再加量。 先验来自 时事政治（n=36）。$/);
});

test("advice: 默认先验不追加来源", () => {
  const text = buildKeypointAdvice(input({}));
  assert.doesNotMatch(text, /先验来自/);
});

test("percent: 去掉无意义的 .0，保留一位小数", () => {
  assert.equal(formatAdvicePercent(0.6), "60%");
  assert.equal(formatAdvicePercent(5 / 12), "41.7%");
  assert.equal(formatAdvicePercent(0.65), "65%");
});

test("catchUpQuestions: 公式正数并 cap q-n", () => {
  assert.equal(
    catchUpQuestions({
      n: 10,
      correct: 7,
      rawAccuracy: 0.9,
      target: 0.8,
      q: 30,
    }),
    10,
  );
  assert.equal(
    catchUpQuestions({
      n: 10,
      correct: 7,
      rawAccuracy: 0.9,
      target: 0.8,
      q: 15,
    }),
    5,
  );
});

test("catchUpQuestions: 真实一致输入下 raw>target 返回 0", () => {
  assert.equal(
    catchUpQuestions({
      n: 16,
      correct: 14,
      rawAccuracy: 0.875,
      target: 0.85,
      q: 189,
    }),
    0,
  );
});

test("catchUpQuestions: 无法计算返回 null", () => {
  assert.equal(
    catchUpQuestions({
      n: 10,
      correct: 5,
      rawAccuracy: null,
      target: 0.65,
      q: 100,
    }),
    null,
  );
  assert.equal(
    catchUpQuestions({
      n: 10,
      correct: 5,
      rawAccuracy: 0.65,
      target: 0.65,
      q: 100,
    }),
    null,
  );
});
