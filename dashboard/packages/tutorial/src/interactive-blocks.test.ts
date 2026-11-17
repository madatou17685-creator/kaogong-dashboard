import assert from "node:assert/strict";
import { test } from "node:test";
import {
  decodeStepDrillAnswers,
  encodeStepDrillAnswers,
  expectedStepAnswers,
  richTextToPlain,
  scoreStepDrill,
  validateSourceCompareBlock,
  validateStepDrillBlock,
} from "./interactive-blocks.ts";
import type {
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
