import test from "node:test";
import assert from "node:assert/strict";
import {
  createShenlunQueue,
  parseShenlunQueue,
  queueIndexOf,
  queueNextKey,
  queuePreviousKey,
  SHENLUN_QUEUE_MAX_ITEMS,
} from "./shenlun-queue.ts";

test("queue：parse 拒绝坏 JSON / 坏版本 / 空 items", () => {
  assert.equal(parseShenlunQueue(null), null);
  assert.equal(parseShenlunQueue("{bad"), null);
  assert.equal(
    parseShenlunQueue(JSON.stringify({ schemaVersion: 2, items: ["a/q1"] })),
    null,
  );
  assert.equal(
    parseShenlunQueue(
      JSON.stringify({ schemaVersion: 1, province: "jiangsu-a", items: [] }),
    ),
    null,
  );
});

test("queue：create 去重、限制长度、保留省份", () => {
  const queue = createShenlunQueue({
    items: ["jiangsu-a-2025/q1", "jiangsu-a-2025/q1", "", "x", "a/b"],
    province: "jiangsu-a",
    now: 100,
    label: "题库筛选",
  });
  assert.ok(queue);
  assert.deepEqual(queue.items, ["jiangsu-a-2025/q1", "a/b"]);
  assert.equal(queue.province, "jiangsu-a");
  assert.equal(queue.label, "题库筛选");
  assert.equal(queue.createdAt, 100);

  const many = createShenlunQueue({
    items: Array.from({ length: 30 }, (_, index) => `p/q${index + 1}`),
    province: "zhejiang-a",
  });
  assert.equal(many?.items.length, SHENLUN_QUEUE_MAX_ITEMS);
});

test("queue：index / next / previous 只认队列内题", () => {
  const queue = createShenlunQueue({
    items: ["p/q1", "p/q2", "p/q3"],
    province: "jiangsu-a",
  });
  assert.ok(queue);
  assert.equal(queueIndexOf(queue, "p/q2"), 1);
  assert.equal(queueNextKey(queue, "p/q1"), "p/q2");
  assert.equal(queuePreviousKey(queue, "p/q2"), "p/q1");
  assert.equal(queueNextKey(queue, "p/q3"), null);
  assert.equal(queuePreviousKey(queue, "p/q1"), null);
  assert.equal(queueIndexOf(queue, "p/q9"), -1);
  assert.equal(queueNextKey(null, "p/q1"), null);
});
