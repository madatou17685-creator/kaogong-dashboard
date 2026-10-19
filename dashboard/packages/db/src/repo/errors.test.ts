import test from "node:test";
import assert from "node:assert/strict";
import {
  flattenWrongTags,
  flattenWrongTree,
} from "./errors.ts";
import type { WrongTreeNode } from "./errors.ts";

const TREE: WrongTreeNode[] = [
  {
    id: 100,
    name: "言语理解与表达",
    questionIds: [1, 2],
    children: [
      {
        id: 200,
        name: "逻辑填空",
        questionIds: [2, 3, 3],
        children: [
          {
            id: 300,
            name: "对应关系-前后呼应",
            questionIds: [2, 4],
          },
          {
            id: 301,
            name: "关联关系-并列关系",
            questionIds: [4],
          },
        ],
      },
      {
        id: 201,
        name: "片段阅读",
        questionIds: [],
      },
    ],
  },
];

test("flattenWrongTags: 保留父子全部成员，按 (questionId, keypointId) 去重", () => {
  const tags = flattenWrongTags(TREE);
  assert.equal(tags.length, 7);
  assert.deepEqual(
    tags.map((t) => `${t.questionId}:${t.keypointId}`).sort(),
    ["1:100", "2:100", "2:200", "2:300", "3:200", "4:300", "4:301"].sort(),
  );
  // 同一节点内重复的 questionId 只保留一条
  assert.equal(tags.filter((t) => t.questionId === 3).length, 1);
});

test("flattenWrongTags: module 继承 depth=0，isLeaf 只看 children", () => {
  const tags = flattenWrongTags(TREE);
  const parent = tags.find((t) => t.keypointId === 100);
  const leaf = tags.find((t) => t.keypointId === 300);
  const emptyLeaf = tags.find((t) => t.keypointId === 201);

  assert.equal(parent?.module, "言语理解与表达");
  assert.equal(parent?.depth, 0);
  assert.equal(parent?.isLeaf, false);

  assert.equal(leaf?.module, "言语理解与表达");
  assert.equal(leaf?.depth, 2);
  assert.equal(leaf?.isLeaf, true);
  assert.equal(
    leaf?.path,
    "言语理解与表达 > 逻辑填空 > 对应关系-前后呼应",
  );

  // 有节点但 questionIds 为空，不会产生成员；这里只验证树形状不报错
  assert.equal(emptyLeaf, undefined);
});

test("flattenWrongTree: canonical 每题一条，不被多标签改变", () => {
  const flat = flattenWrongTree(TREE);
  assert.equal(flat.length, 4);
  const q2 = flat.find((f) => f.questionId === 2);
  assert.equal(q2?.leafName, "对应关系-前后呼应");
  assert.equal(q2?.depth, 2);
  assert.equal(q2?.fullPath, "言语理解与表达 > 逻辑填空 > 对应关系-前后呼应");
});
