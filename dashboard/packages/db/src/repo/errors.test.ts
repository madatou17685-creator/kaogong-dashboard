import test from "node:test";
import assert from "node:assert/strict";
import { getWrongDebt } from "../queries/errors.ts";
import {
  flattenWrongTags,
  flattenWrongTree,
  incrementMisses,
} from "./errors.ts";
import type { WrongTreeNode } from "./errors.ts";
import { openTestDb } from "../testing.ts";

const NOW = Date.parse("2026-11-16T12:00:00+08:00");

function seedWrong(
  db: ReturnType<typeof openTestDb>,
  id: number,
  opts: {
    module?: string;
    missCount?: number;
    lastMissAt?: number | null;
    clearedAt?: number | null;
  } = {},
): void {
  db.prepare(
    `INSERT INTO wrong_questions
       (question_id, module, leaf_name, full_path,
        first_seen_at, last_seen_at, cleared_at, miss_count, last_miss_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    opts.module ?? "言语理解与表达",
    `leaf-${id}`,
    `${opts.module ?? "言语理解与表达"} > leaf-${id}`,
    NOW - 10 * 86_400_000,
    NOW,
    opts.clearedAt ?? null,
    opts.missCount ?? 0,
    opts.lastMissAt ?? null,
  );
}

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

test("incrementMisses: 出现不计 miss、未出现 +1、同日重复不累加", () => {
  const db = openTestDb();
  try {
    seedWrong(db, 1);
    seedWrong(db, 2);
    seedWrong(db, 3);

    incrementMisses(db, [1], NOW);

    const after1 = db
      .prepare(
        "SELECT question_id, miss_count, last_miss_at, cleared_at FROM wrong_questions ORDER BY question_id",
      )
      .all() as unknown as Array<{
      question_id: number;
      miss_count: number;
      last_miss_at: number | null;
      cleared_at: number | null;
    }>;
    assert.equal(after1[0]?.miss_count, 0); // 出现
    assert.equal(after1[1]?.miss_count, 1); // 未出现
    assert.equal(after1[2]?.miss_count, 1);
    assert.equal(after1[1]?.last_miss_at, NOW);
    assert.equal(after1[1]?.cleared_at, null);

    // 同一上海自然日再跑：未出现的题不应从 1 涨到 2
    incrementMisses(db, [1], NOW + 3_600_000);
    const after2 = db
      .prepare("SELECT miss_count FROM wrong_questions WHERE question_id = 2")
      .get() as { miss_count: number };
    assert.equal(after2.miss_count, 1);
  } finally {
    db.close();
  }
});

test("incrementMisses: 跨上海自然日 +1 到 2 时写 cleared_at", () => {
  const db = openTestDb();
  try {
    seedWrong(db, 1, {
      missCount: 1,
      lastMissAt: NOW - 86_400_000,
    });
    seedWrong(db, 2);

    incrementMisses(db, [2], NOW);

    const row = db
      .prepare(
        "SELECT miss_count, last_miss_at, cleared_at FROM wrong_questions WHERE question_id = 1",
      )
      .get() as {
      miss_count: number;
      last_miss_at: number;
      cleared_at: number | null;
    };
    assert.equal(row.miss_count, 2);
    assert.equal(row.last_miss_at, NOW);
    assert.equal(row.cleared_at, NOW);
  } finally {
    db.close();
  }
});

test("incrementMisses: 已 cleared 的题不再计入", () => {
  const db = openTestDb();
  try {
    const clearedAt = NOW - 86_400_000;
    seedWrong(db, 1, { missCount: 2, lastMissAt: clearedAt, clearedAt });
    seedWrong(db, 2);

    incrementMisses(db, [2], NOW);

    const row = db
      .prepare(
        "SELECT miss_count, last_miss_at, cleared_at FROM wrong_questions WHERE question_id = 1",
      )
      .get() as {
      miss_count: number;
      last_miss_at: number;
      cleared_at: number | null;
    };
    assert.equal(row.miss_count, 2);
    assert.equal(row.last_miss_at, clearedAt);
    assert.equal(row.cleared_at, clearedAt);
  } finally {
    db.close();
  }
});

test("getWrongDebt: 观测账龄只统计活跃错题（排除已清除题）", () => {
  const db = openTestDb();
  try {
    seedWrong(db, 1, { clearedAt: null });
    seedWrong(db, 2, { clearedAt: NOW - 86_400_000 });
    const debt = getWrongDebt(db, NOW);
    assert.equal(debt.active, 1);
    assert.equal(debt.cleared, 1);
    const bucketSum = debt.ageBuckets.reduce((s, b) => s + b.count, 0);
    assert.equal(bucketSum, 1);
  } finally {
    db.close();
  }
});
