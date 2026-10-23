import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ARGUMENT_ROLES,
  ARGUMENT_ROLE_LABELS,
  decodeAssignments,
  encodeAssignments,
  scoreAssignments,
  validateArgumentSortBlock,
  validateArgumentStructureBlock,
} from "./argument-blocks.ts";

function structure(overrides: Record<string, unknown> = {}) {
  return {
    id: "as1",
    type: "argument-structure",
    title: "结构拆解",
    segments: [
      { id: "s1", text: "所有哺乳动物都是恒温动物。", role: "premise" },
      { id: "s2", text: "鲸是哺乳动物。", role: "premise" },
      { id: "s3", text: "所以鲸是恒温动物。", role: "conclusion" },
    ],
    explanation: [[{ text: "两个前提推出结论。" }]],
    ...overrides,
  };
}

function sortBlock(overrides: Record<string, unknown> = {}) {
  return {
    id: "sort1",
    type: "argument-sort",
    title: "分类",
    buckets: [
      { id: "strengthen", label: "加强", tone: "positive" },
      { id: "weaken", label: "削弱", tone: "negative" },
      { id: "neither", label: "无关", tone: "neutral" },
    ],
    items: [
      {
        id: "i1",
        text: "咖啡因会使心率加快。",
        bucket: "strengthen",
        note: "提供机制。",
      },
      {
        id: "i2",
        text: "喝咖啡的人同时吸烟。",
        bucket: "weaken",
        note: "另有他因。",
      },
      { id: "i3", text: "咖啡豆产自南美。", bucket: "neither" },
    ],
    explanation: [[{ text: "加强补机制，削弱找他因，产地无关。" }]],
    ...overrides,
  };
}

test("ARGUMENT_ROLES：四种角色与中文标签", () => {
  assert.deepEqual([...ARGUMENT_ROLES], [
    "background",
    "premise",
    "conclusion",
    "question",
  ]);
  assert.equal(ARGUMENT_ROLE_LABELS.premise, "论据");
  assert.equal(ARGUMENT_ROLE_LABELS.question, "提问句");
});

test("validateArgumentStructureBlock：合法块没有问题", () => {
  assert.deepEqual(validateArgumentStructureBlock(structure()), []);
});

test("validateArgumentStructureBlock：段数、重复 id、非法 role、空文字、空解析", () => {
  assert.match(
    validateArgumentStructureBlock(
      structure({ segments: [{ id: "s1", text: "甲", role: "premise" }] }),
    ).join("|"),
    /2–8/,
  );
  assert.match(
    validateArgumentStructureBlock(
      structure({
        segments: [
          { id: "s1", text: "甲", role: "premise" },
          { id: "s1", text: "乙", role: "conclusion" },
        ],
      }),
    ).join("|"),
    /重复/,
  );
  assert.match(
    validateArgumentStructureBlock(
      structure({
        segments: [
          { id: "s1", text: "甲", role: "cause" },
          { id: "s2", text: "乙", role: "conclusion" },
        ],
      }),
    ).join("|"),
    /role 非法/,
  );
  assert.match(
    validateArgumentStructureBlock(
      structure({
        segments: [
          { id: "s1", text: "   ", role: "premise" },
          { id: "s2", text: "乙", role: "conclusion" },
        ],
      }),
    ).join("|"),
    /text 不能为空/,
  );
  assert.match(
    validateArgumentStructureBlock(
      structure({ explanation: [] }),
    ).join("|"),
    /explanation/,
  );
});

test("validateArgumentSortBlock：合法块没有问题", () => {
  assert.deepEqual(validateArgumentSortBlock(sortBlock()), []);
});

test("validateArgumentSortBlock：桶数、缺桶、重复 id、空 note、空解析", () => {
  assert.match(
    validateArgumentSortBlock(
      sortBlock({ buckets: [{ id: "only", label: "唯一" }] }),
    ).join("|"),
    /2–4/,
  );
  assert.match(
    validateArgumentSortBlock(
      sortBlock({
        items: [{ id: "i1", text: "甲", bucket: "missing" }],
      }),
    ).join("|"),
    /bucket 不存在/,
  );
  assert.match(
    validateArgumentSortBlock(
      sortBlock({
        items: [
          { id: "i1", text: "甲", bucket: "strengthen" },
          { id: "i1", text: "乙", bucket: "weaken" },
        ],
      }),
    ).join("|"),
    /重复/,
  );
  assert.match(
    validateArgumentSortBlock(
      sortBlock({
        items: [
          { id: "i1", text: "甲", bucket: "strengthen", note: " " },
          { id: "i2", text: "乙", bucket: "weaken" },
        ],
      }),
    ).join("|"),
    /note 不能为空/,
  );
  assert.match(
    validateArgumentSortBlock(sortBlock({ explanation: [] })).join("|"),
    /explanation/,
  );
});

test("encodeAssignments / decodeAssignments：往返与坏 JSON", () => {
  const assignments: Array<[string, string]> = [
    ["s1", "premise"],
    ["s2", "conclusion"],
  ];
  const encoded = encodeAssignments(assignments);
  assert.equal(encoded, JSON.stringify(assignments));
  assert.deepEqual(decodeAssignments(encoded), assignments);
  assert.deepEqual(decodeAssignments("{bad json"), []);
  assert.deepEqual(decodeAssignments("{}"), []);
  assert.deepEqual(decodeAssignments(null), []);
});

test("scoreAssignments：全对 true；错一个/少一个/多一个/重复 false", () => {
  const expected = { s1: "premise", s2: "conclusion" };
  assert.equal(
    scoreAssignments(expected, [
      ["s1", "premise"],
      ["s2", "conclusion"],
    ]),
    true,
  );
  assert.equal(
    scoreAssignments(expected, [
      ["s1", "premise"],
      ["s2", "premise"],
    ]),
    false,
  );
  assert.equal(scoreAssignments(expected, [["s1", "premise"]]), false);
  assert.equal(
    scoreAssignments(expected, [
      ["s1", "premise"],
      ["s2", "conclusion"],
      ["s3", "question"],
    ]),
    false,
  );
  assert.equal(
    scoreAssignments(expected, [
      ["s1", "premise"],
      ["s1", "premise"],
    ]),
    false,
  );
  assert.equal(scoreAssignments({}, []), false);
});
