import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyzeCalcInput,
  decodeStepDrillAnswers,
  encodeStepDrillAnswers,
  expectedStepAnswers,
  parseCalcInput,
  richTextToPlain,
  scoreCalcInput,
  scoreStepDrill,
  validateCalcInputBlock,
  validateSourceCompareBlock,
  validateStepDrillBlock,
} from "./interactive-blocks.ts";
import type {
  RawCalcInputBlock,
  RawSourceCompareBlock,
  RawStepDrillBlock,
} from "./raw-types.ts";

function sourceCompare(
  overrides: Partial<RawSourceCompareBlock> = {},
): RawSourceCompareBlock {
  return {
    id: "sc1",
    type: "source-compare",
    title: "原稿怎么说",
    quotes: [
      {
        sourceName: "薛睿",
        sourceKind: "primary",
        page: 1,
        text: "题干通过逻辑连词，给出了数个逻辑条件。",
        note: "原稿把题干拆成条件 + 事实真。",
      },
    ],
    ourReading: [[{ text: "先把每个条件翻译成箭头，再代入事实真。" }]],
    difference: [[{ text: "本站把否定前件/肯定后件单独列为易错点。" }]],
    sourceBlockId: "page-pdf-01",
    ...overrides,
  };
}

function stepDrill(
  overrides: Partial<RawStepDrillBlock> = {},
): RawStepDrillBlock {
  return {
    id: "sd1",
    type: "step-drill",
    title: "六问条件链",
    intro: [[{ text: "每一步只看一个事实。" }]],
    steps: [
      {
        id: "s1",
        prompt: "评为优秀员工，能推出什么？",
        options: [
          { key: "A", text: "发年终奖", note: "肯前必肯后。" },
          { key: "B", text: "没发年终奖", note: "与条件矛盾。" },
          { key: "C", text: "无法确定", note: "前件已真，不是无法确定。" },
        ],
        answer: "A",
        explanation: [[{ text: "评优 → 发年终奖。" }]],
      },
      {
        id: "s2",
        prompt: "没发年终奖，能推出什么？",
        options: [
          { key: "A", text: "评优", note: "肯后推不出。" },
          { key: "B", text: "没评优", note: "否后必否前。" },
          { key: "C", text: "无法确定", note: "逆否可以确定。" },
        ],
        answer: "B",
        explanation: [[{ text: "否后必否前。" }]],
      },
    ],
    summary: [[{ text: "顺推用肯前，逆推用否后。" }]],
    ...overrides,
  };
}

test("richTextToPlain：拼接 token 文本并归一空白", () => {
  assert.equal(
    richTextToPlain([
      { text: "如果 A，" },
      { text: "那么 B。" },
    ]),
    "如果 A，那么 B。",
  );
  assert.equal(richTextToPlain("原稿 p.1"), "原稿 p.1");
  assert.equal(
    richTextToPlain([
      { text: "基期值", style: "color-blue", hintTerms: ["基期"] },
      { text: "：", style: "strong" },
      { text: "特定对象", style: "underline-wavy", markerTone: "rose" },
    ]),
    "基期值：特定对象",
  );
});

test("source-compare：合法块通过", () => {
  assert.deepEqual(validateSourceCompareBlock(sourceCompare()), []);
});

test("source-compare：摘录过长失败", () => {
  const block = sourceCompare({
    quotes: [
      {
        sourceName: "薛睿",
        sourceKind: "primary",
        page: 1,
        text: "字".repeat(81),
      },
    ],
  });
  assert.ok(
    validateSourceCompareBlock(block).some((problem) =>
      problem.includes("超过 80 字上限"),
    ),
  );
});

test("source-compare：页码不在 source-pages 失败", () => {
  const block = sourceCompare();
  const problems = validateSourceCompareBlock(block, {
    pageNumbers: new Set([2, 3]),
  });
  assert.ok(problems.some((problem) => problem.includes("不在 source-pages")));
});

test("source-compare：快照教程用 locator 也合法", () => {
  const block = sourceCompare({
    quotes: [
      {
        sourceName: "小P 讲义",
        sourceKind: "primary",
        locator: "本页 · 本节重点第 1 条",
        text: "当变化幅度超过 10%，且接近常见百分数时，优先用份数思想。",
      },
    ],
  });
  assert.deepEqual(validateSourceCompareBlock(block), []);
});

test("source-compare：page 与 locator 都没有失败", () => {
  const block = sourceCompare({
    quotes: [
      {
        sourceName: "小P 讲义",
        sourceKind: "primary",
        text: "份数法追求快速定位。",
      },
    ],
  });
  assert.ok(
    validateSourceCompareBlock(block).includes("quotes[0] 必须写 page 或 locator"),
  );
});

test("source-compare：空缺省标题失败", () => {
  const block = sourceCompare({ leftTitle: " ", rightTitle: "" });
  const problems = validateSourceCompareBlock(block);
  assert.ok(problems.includes("leftTitle 为空"));
  assert.ok(problems.includes("rightTitle 为空"));
});

test("source-compare：空 ourReading / 空 difference 失败", () => {
  const block = sourceCompare({
    ourReading: [],
    difference: [],
  });
  const problems = validateSourceCompareBlock(block);
  assert.ok(problems.includes("ourReading 为空"));
  assert.ok(problems.includes("difference 存在但为空"));
});

test("step-drill：合法块通过", () => {
  assert.deepEqual(validateStepDrillBlock(stepDrill()), []);
});

test("step-drill：少于两步失败", () => {
  const block = stepDrill({
    steps: [stepDrill().steps[0]!],
  });
  assert.deepEqual(validateStepDrillBlock(block), ["steps 少于 2 步"]);
});

test("step-drill：重复 step id / 重复 option key / answer 不在 options 失败", () => {
  const block = stepDrill();
  block.steps[1]!.id = "s1";
  block.steps[1]!.options[1]!.key = "A";
  block.steps[1]!.answer = "Z";
  const problems = validateStepDrillBlock(block);
  assert.ok(problems.some((problem) => problem.includes("id 重复")));
  assert.ok(problems.some((problem) => problem.includes("选项 key 重复")));
  assert.ok(problems.some((problem) => problem.includes("answer 不在")));
});

test("step-drill：空解析失败", () => {
  const block = stepDrill();
  block.steps[0]!.explanation = [];
  assert.ok(
    validateStepDrillBlock(block).some((problem) =>
      problem.includes("explanation 为空"),
    ),
  );
});

test("step-drill：编码/解码往返", () => {
  const assignments: Array<[string, string]> = [
    ["s1", "A"],
    ["s2", "B"],
  ];
  const encoded = encodeStepDrillAnswers(assignments);
  assert.deepEqual(decodeStepDrillAnswers(encoded), assignments);
});

test("step-drill：坏 JSON / 坏结构解码为空数组", () => {
  assert.deepEqual(decodeStepDrillAnswers("not-json"), []);
  assert.deepEqual(decodeStepDrillAnswers(JSON.stringify([["s1"]])), []);
  assert.deepEqual(decodeStepDrillAnswers(null), []);
});

test("step-drill：全对才正确", () => {
  const expected = expectedStepAnswers(stepDrill());
  assert.deepEqual(expected, { s1: "A", s2: "B" });
  assert.equal(
    scoreStepDrill(expected, [
      ["s1", "A"],
      ["s2", "B"],
    ]),
    true,
  );
  assert.equal(
    scoreStepDrill(expected, [
      ["s1", "A"],
      ["s2", "C"],
    ]),
    false,
  );
  assert.equal(scoreStepDrill(expected, [["s1", "A"]]), false);
});

function calcInput(
  overrides: Partial<RawCalcInputBlock> = {},
): RawCalcInputBlock {
  return {
    id: "ci1",
    type: "calc-input",
    title: "估算增量",
    prompt: "现期 17606.1，增长 12.3%，增量约为多少亿元？",
    unit: "亿元",
    answerValue: 1928.9,
    tolerance: 30,
    hint: "12.3% 接近 1/8，先除 9。",
    explanation: [[{ text: "17606.1 ÷ 9 ≈ 1956，实际略低，约 1929。" }]],
    ...overrides,
  };
}

test("calc-input：合法块通过", () => {
  assert.deepEqual(validateCalcInputBlock(calcInput()), []);
});

test("calc-input：容差必须大于 0", () => {
  const block = calcInput({ tolerance: 0 });
  assert.ok(
    validateCalcInputBlock(block).includes("tolerance 必须是大于 0 的有限数值"),
  );
});

test("calc-input：空解析失败", () => {
  const block = calcInput({ explanation: [] });
  assert.ok(validateCalcInputBlock(block).includes("explanation 为空"));
});

test("calc-input：解析千分位/空格/负号", () => {
  assert.equal(parseCalcInput("1,928.9"), 1928.9);
  assert.equal(parseCalcInput(" -0.23 "), -0.23);
  assert.equal(parseCalcInput("+46"), 46);
  assert.equal(parseCalcInput("3.2万"), null);
  assert.equal(parseCalcInput(""), null);
});

test("calc-input：绝对容差判分", () => {
  const block = calcInput();
  assert.deepEqual(scoreCalcInput(block, "1928"), { correct: true, value: 1928 });
  assert.deepEqual(scoreCalcInput(block, "1890"), {
    correct: false,
    value: 1890,
  });
  assert.deepEqual(scoreCalcInput(block, "1958.9"), {
    correct: true,
    value: 1958.9,
  });
  assert.deepEqual(scoreCalcInput(block, "1959"), {
    correct: false,
    value: 1959,
  });
});

test("calc-input：反馈包含区间/方向/相对误差", () => {
  const block = calcInput();
  const good = analyzeCalcInput(block, "1928");
  assert.equal(good.correct, true);
  assert.equal(good.direction, "under");
  assert.equal(good.magnitudeFactor, null);
  assert.equal(good.percentLooksDecimal, false);
  assert.equal(good.allowedMin, 1898.9);
  assert.equal(good.allowedMax, 1958.9);
  assert.ok(good.relativeError !== null && good.relativeError < 0.01);

  const under = analyzeCalcInput(block, "1800");
  assert.equal(under.correct, false);
  assert.equal(under.direction, "under");
  assert.ok(under.diff !== null && Math.abs(under.diff + 128.9) < 0.01);
  assert.ok(under.relativeError !== null && under.relativeError > 0.06);
  assert.equal(under.magnitudeFactor, null);
});

test("calc-input：10 倍量级提示", () => {
  const block = calcInput();
  const ten = analyzeCalcInput(block, "18000");
  assert.equal(ten.correct, false);
  assert.equal(ten.direction, "over");
  assert.equal(ten.magnitudeFactor, 10);

  const tenth = analyzeCalcInput(block, "180");
  assert.equal(tenth.magnitudeFactor, 0.1);
});

test("calc-input：百分数填成小数时提示", () => {
  const block = {
    ...calcInput(),
    unit: "%",
    answerValue: 12,
    tolerance: 0.5,
  };
  const decimal = analyzeCalcInput(block, "0.12");
  assert.equal(decimal.correct, false);
  assert.equal(decimal.percentLooksDecimal, true);
  assert.equal(decimal.magnitudeFactor, 0.01);

  const integer = analyzeCalcInput(block, "12");
  assert.equal(integer.correct, true);
  assert.equal(integer.percentLooksDecimal, false);
});

test("calc-input：answerValue=0 时相对误差为 null", () => {
  const block = {
    ...calcInput(),
    answerValue: 0,
    tolerance: 0.5,
  };
  const zero = analyzeCalcInput(block, "2");
  assert.equal(zero.correct, false);
  assert.equal(zero.relativeError, null);
  assert.equal(zero.magnitudeFactor, null);
});
