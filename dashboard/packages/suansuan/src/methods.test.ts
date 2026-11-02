import assert from "node:assert/strict";
import test from "node:test";
import {
  SUANSUAN_METHOD_CARDS,
  SUANSUAN_METHOD_TIPS,
  SUANSUAN_SECTION_LABELS,
  SUANSUAN_TYPE_LABELS,
  suansuanHintForType,
  suansuanMethodCard,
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
