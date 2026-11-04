import assert from "node:assert/strict";
import test from "node:test";
import {
  expectedSuansuanAnswerText,
  gradeSuansuanAnswer,
  normalizeSuansuanNumber,
  suansuanAllowedRangeText,
  suansuanAnswerTolerance,
} from "./grading.ts";
import { SUANSUAN_FIXTURE_QUESTIONS } from "./test-fixtures.ts";
import type { SuansuanQuestion, SuansuanType } from "./types.ts";

function question(type: SuansuanType, index = 1): SuansuanQuestion {
  const found = SUANSUAN_FIXTURE_QUESTIONS.find(
    (item) =>
      item.cohort === 61 &&
      item.assignment === 1 &&
      item.type === type &&
      item.index === index,
  );
  if (found === undefined) throw new Error(`fixture 缺少 ${type}-${index}`);
  return found;
}

function toFullWidth(text: string): string {
  return text
    .replace(/[0-9]/g, (char) => "０１２３４５６７８９"[Number(char)] ?? char)
    .replace(/-/g, "－")
    .replace(/%/g, "％");
}

test("数字归一化：全角、千分位、百分号、全角负号", () => {
  assert.equal(normalizeSuansuanNumber("１２３４"), 1234);
  assert.equal(normalizeSuansuanNumber("1,234.5"), 1234.5);
  assert.equal(normalizeSuansuanNumber("１，２３４"), 1234);
  assert.equal(normalizeSuansuanNumber("－１２３"), -123);
  assert.equal(normalizeSuansuanNumber("154.23％"), 154.23);
  assert.equal(normalizeSuansuanNumber(" .5 "), 0.5);
  assert.equal(normalizeSuansuanNumber("+3"), 3);
});

test("数字归一化：拒绝指数、NaN、Infinity 与畸形输入", () => {
  for (const raw of [
    "",
    "   ",
    "NaN",
    "Infinity",
    "1e3",
    "0x10",
    "12.3.4",
    "1,2,3",
    "%",
    "12%3",
  ]) {
    assert.equal(normalizeSuansuanNumber(raw), null, raw);
  }
});

test("求和/减法：整数精确，非整数拒绝", () => {
  const sum = question("sum");
  assert.equal(sum.type, "sum");
  if (sum.type !== "sum") return;
  const correct = gradeSuansuanAnswer(sum, {
    kind: "number",
    value: String(sum.exact),
  });
  assert.equal(correct.parsed, true);
  assert.equal(correct.correct, true);
  const wrong = gradeSuansuanAnswer(sum, {
    kind: "number",
    value: String(sum.exact + 1),
  });
  assert.equal(wrong.correct, false);
  const notInteger = gradeSuansuanAnswer(sum, {
    kind: "number",
    value: `${sum.exact}.5`,
  });
  assert.equal(notInteger.parsed, false);

  const subtract = question("subtract");
  assert.equal(subtract.type, "subtract");
  if (subtract.type !== "subtract") return;
  assert.equal(
    gradeSuansuanAnswer(subtract, {
      kind: "number",
      value: String(subtract.exact),
    }).correct,
    true,
  );
  assert.equal(
    gradeSuansuanAnswer(subtract, {
      kind: "number",
      value: String(subtract.exact - 1),
    }).correct,
    false,
  );
  assert.equal(expectedSuansuanAnswerText(sum), String(sum.exact));
});

test("乘法：±1% 边界含等号，越界判错，展示 1 位小数", () => {
  const multiply = question("multiply");
  assert.equal(multiply.type, "multiply");
  if (multiply.type !== "multiply") return;
  const exact = multiply.exact;
  const tolerance = Math.abs(exact) * 0.01;

  assert.equal(
    gradeSuansuanAnswer(multiply, { kind: "number", value: String(multiply.answer) })
      .correct,
    true,
  );
  assert.equal(
    gradeSuansuanAnswer(multiply, {
      kind: "number",
      value: String(exact + tolerance),
    }).correct,
    true,
  );
  assert.equal(
    gradeSuansuanAnswer(multiply, {
      kind: "number",
      value: String(exact - tolerance),
    }).correct,
    true,
  );
  assert.equal(
    gradeSuansuanAnswer(multiply, {
      kind: "number",
      value: String(exact + tolerance + 0.001),
    }).correct,
    false,
  );
  assert.match(expectedSuansuanAnswerText(multiply), /^\d+\.\d$/);
  assert.match(
    suansuanAllowedRangeText(multiply) ?? "",
    /^\d+\.\d–\d+\.\d（±1%）$/,
  );
});

test("容差下限：小数值乘法仍用旧口径 ±0.05", () => {
  const multiply = question("multiply");
  assert.equal(multiply.type, "multiply");
  if (multiply.type !== "multiply") return;
  const small = { ...multiply, exact: 4.2 };
  const tolerance = suansuanAnswerTolerance(small);
  assert.equal(tolerance?.tolerance, 0.05);
  assert.equal(tolerance?.relative, false);
  assert.equal(
    gradeSuansuanAnswer(small, { kind: "number", value: "4.25" }).correct,
    true,
  );
  assert.equal(
    gradeSuansuanAnswer(small, { kind: "number", value: "4.26" }).correct,
    false,
  );
});

test("除法：±1% 边界含等号，>100% 不截断，输入按百分数", () => {
  const divide = question("divide");
  assert.equal(divide.type, "divide");
  if (divide.type !== "divide") return;
  const exactPct = divide.exactPct;
  const tolerance = Math.abs(exactPct) * 0.01;

  assert.equal(
    gradeSuansuanAnswer(divide, {
      kind: "number",
      value: String(divide.answerPct),
    }).correct,
    true,
  );
  assert.equal(
    gradeSuansuanAnswer(divide, {
      kind: "number",
      value: String(exactPct + tolerance),
    }).correct,
    true,
  );
  assert.equal(
    gradeSuansuanAnswer(divide, {
      kind: "number",
      value: String(exactPct + tolerance + 0.001),
    }).correct,
    false,
  );
  assert.match(expectedSuansuanAnswerText(divide), /^\d+\.\d{2}%$/);
  assert.match(
    suansuanAllowedRangeText(divide) ?? "",
    /^\d+\.\d{2}–\d+\.\d{2}（±1%）$/,
  );

  const over100 = question("divide", 2);
  assert.equal(over100.type, "divide");
  if (over100.type !== "divide") return;
  assert.ok(over100.exactPct > 100);
  const result = gradeSuansuanAnswer(over100, {
    kind: "number",
    value: `${over100.answerPct.toFixed(2)}%`,
  });
  assert.equal(result.parsed, true);
  assert.equal(result.correct, true);
  assert.ok(result.userText.endsWith("%"));
});

test("分数比较：精确匹配，未选拒绝", () => {
  const compare = question("compare");
  assert.equal(compare.type, "compare");
  if (compare.type !== "compare") return;
  assert.equal(
    gradeSuansuanAnswer(compare, { kind: "compare", value: compare.answer }).correct,
    true,
  );
  assert.equal(
    gradeSuansuanAnswer(compare, {
      kind: "compare",
      value: compare.answer === "<" ? ">" : "<",
    }).correct,
    false,
  );
  assert.equal(
    gradeSuansuanAnswer(compare, { kind: "compare", value: null }).parsed,
    false,
  );
});

test("假设分配：A+X=B 且 A 在 ±1% 内；负增长率 X 可为负", () => {
  const assume = question("assume");
  assert.equal(assume.type, "assume");
  if (assume.type !== "assume") return;
  const tolerance = suansuanAnswerTolerance(assume);
  assert.equal(tolerance?.relative, true);
  const tol = tolerance?.tolerance ?? 0;
  assert.ok(tol > 1);

  const correct = gradeSuansuanAnswer(assume, {
    kind: "pair",
    a: String(assume.answerA),
    x: String(assume.answerX),
  });
  assert.equal(correct.parsed, true);
  assert.equal(correct.correct, true);

  const sumBroken = gradeSuansuanAnswer(assume, {
    kind: "pair",
    a: String(assume.answerA),
    x: String(assume.answerX + 1),
  });
  assert.equal(sumBroken.correct, false);
  assert.match(sumBroken.detail, /A\+X/);

  const nearA = assume.answerA + Math.max(1, Math.floor(tol * 0.5));
  const nearX = assume.current - nearA;
  assert.equal(
    gradeSuansuanAnswer(assume, {
      kind: "pair",
      a: String(nearA),
      x: String(nearX),
    }).correct,
    true,
  );

  const farA = assume.answerA + Math.ceil(tol) + 1;
  const farX = assume.current - farA;
  const aOff = gradeSuansuanAnswer(assume, {
    kind: "pair",
    a: String(farA),
    x: String(farX),
  });
  assert.equal(aOff.correct, false);
  assert.match(aOff.detail, /超出/);

  assert.match(
    suansuanAllowedRangeText(assume) ?? "",
    /^A \d+–\d+（±1%）$/,
  );

  const negative = SUANSUAN_FIXTURE_QUESTIONS.find(
    (item) => item.type === "assume" && item.ratePct < 0,
  );
  assert.notEqual(negative, undefined);
  if (negative === undefined || negative.type !== "assume") return;
  assert.ok(negative.answerX < 0);
  const negativeResult = gradeSuansuanAnswer(negative, {
    kind: "pair",
    a: String(negative.answerA),
    x: String(negative.answerX),
  });
  assert.equal(negativeResult.correct, true);
  assert.equal(negativeResult.answer?.kind, "pair");
  if (negativeResult.answer?.kind === "pair") {
    assert.ok(negativeResult.answer.x < 0);
  }

  assert.equal(
    gradeSuansuanAnswer(assume, { kind: "pair", a: "1.5", x: "2" }).parsed,
    false,
  );
});

test("全角/千分位输入可直接判分", () => {
  const sum = question("sum");
  assert.equal(sum.type, "sum");
  if (sum.type !== "sum") return;
  const withCommas = String(sum.exact).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    ",",
  );
  assert.equal(
    gradeSuansuanAnswer(sum, { kind: "number", value: toFullWidth(withCommas) })
      .correct,
    true,
  );

  const divide = question("divide");
  assert.equal(divide.type, "divide");
  if (divide.type !== "divide") return;
  assert.equal(
    gradeSuansuanAnswer(divide, {
      kind: "number",
      value: toFullWidth(`${divide.answerPct.toFixed(2)}%`),
    }).correct,
    true,
  );
});
