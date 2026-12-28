import assert from "node:assert/strict";
import test from "node:test";
import {
  INFINITE_DRILL_METHOD_CARDS,
  SUANSUAN_METHOD_CARDS,
  SUANSUAN_METHOD_TIPS,
  SUANSUAN_SECTION_LABELS,
  SUANSUAN_TYPE_LABELS,
  suansuanHintForType,
  suansuanMethodCard,
  suansuanStepDemo,
} from "./methods.ts";
import { SUANSUAN_TYPES } from "./bank-index.ts";

test("方法卡 6 类齐全，每卡 3–5 条要点 + 微例子 + 来源", () => {
  assert.equal(SUANSUAN_METHOD_CARDS.length, 6);
  assert.deepEqual(
    SUANSUAN_METHOD_CARDS.map((card) => card.type),
    [...SUANSUAN_TYPES],
  );
  for (const card of SUANSUAN_METHOD_CARDS) {
    assert.ok(card.steps.length >= 3 && card.steps.length <= 5, card.type);
    assert.ok(card.whenToUse.length > 0, card.type);
    assert.ok(card.example.prompt.length > 0, card.type);
    assert.ok(card.example.answer.length > 0, card.type);
    assert.ok(card.example.note.length > 0, card.type);
    assert.match(card.example.note, /示例/, card.type);
    assert.match(card.source, /四海速算讲义/, card.type);
    assert.match(card.source, /个人学习整理/, card.type);
    assert.equal(suansuanMethodCard(card.type).title, card.title);
  }
});

test("错题提示覆盖 6 类且非空", () => {
  for (const type of SUANSUAN_TYPES) {
    assert.ok(SUANSUAN_METHOD_TIPS[type].length > 0, type);
    assert.equal(suansuanHintForType(type), SUANSUAN_METHOD_TIPS[type]);
  }
});

test("未核实的方法不复述步骤（21/12、错位叠加）", () => {
  const text = JSON.stringify(SUANSUAN_METHOD_CARDS) + JSON.stringify(SUANSUAN_METHOD_TIPS);
  assert.equal(text.includes("21/12"), false);
  assert.equal(text.includes("错位叠加"), false);
});

test("题型/分节中文标签", () => {
  assert.equal(SUANSUAN_TYPE_LABELS.sum, "求和");
  assert.equal(SUANSUAN_TYPE_LABELS.assume, "假设分配/415");
  assert.equal(SUANSUAN_SECTION_LABELS.basic, "练习一 基础运算");
  assert.equal(SUANSUAN_SECTION_LABELS.assume, "练习三 假设分配/415");
});

test("扩展高频速算方法卡 8 类齐全且不污染 SS-12 的 6 张基础卡", () => {
  assert.equal(SUANSUAN_METHOD_CARDS.length, 6);
  assert.equal(INFINITE_DRILL_METHOD_CARDS.length, 8);
  for (const card of INFINITE_DRILL_METHOD_CARDS) {
    assert.ok(card.steps.length >= 3 && card.steps.length <= 5, card.kind);
    assert.ok(card.drillHref.startsWith("/suansuan/infinite?kind="), card.kind);
    assert.ok(card.tutorialHref.startsWith("/tutorials/ziliaofenxi/"), card.kind);
    assert.match(card.example.note, /示例/, card.kind);
  }
});

test("suansuanStepDemo 对 assume 题按 |R| 智能分流（化除为乘 / 415 / 假设分配）", () => {
  const base = {
    cohort: 61 as const,
    assignment: 1,
    section: "assume" as const,
    type: "assume" as const,
    index: 1,
    source: { workbookPdfPage: 3, workbookPrintedPage: 2, answerPdfPage: 1 },
    keyStatus: "matched" as const,
    answerSource: "key" as const,
  };
  const negDemo = suansuanStepDemo({
    ...base,
    id: "ss-61-01-assume-01",
    current: 1000,
    ratePct: -5,
    answerA: 1053,
    answerX: -53,
    exactA: 1052.63,
  });
  assert.match(negDemo, /化除为乘/);

  const m415Demo = suansuanStepDemo({
    ...base,
    id: "ss-61-01-assume-02",
    current: 4800,
    ratePct: 24.8,
    answerA: 3846,
    answerX: 954,
    exactA: 3846.15,
  });
  assert.match(m415Demo, /415 份数法/);

  const assumeDemo = suansuanStepDemo({
    ...base,
    id: "ss-61-01-assume-03",
    current: 1350,
    ratePct: 18.6,
    answerA: 1138,
    answerX: 212,
    exactA: 1138.28,
  });
  assert.match(assumeDemo, /假设分配/);
});
