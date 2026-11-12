import test from "node:test";
import assert from "node:assert/strict";
import {
  SHENLUN_HUB_ERRORS_STORAGE_KEY,
  SHENLUN_HUB_PLAN_STORAGE_KEY,
  confirmShenlunHubErrorRecurrence,
  countShenlunHubPlanCompleted,
  emptyShenlunHubErrors,
  emptyShenlunHubPlan,
  filterShenlunHubErrorsByPaper,
  getShenlunHubErrorSeverity,
  isShenlunHubPlanItemComplete,
  parseShenlunHubErrors,
  parseShenlunHubPlan,
  recordShenlunHubError,
  removeShenlunHubError,
  setShenlunHubPlanItem,
  shenlunHubErrorKey,
  shenlunHubPlanKey,
  updateShenlunHubErrorMetadata,
  upsertShenlunHubError,
} from "./shenlun-hub-storage.ts";

test("hub 存储 key 固定且互不覆盖", () => {
  assert.equal(SHENLUN_HUB_ERRORS_STORAGE_KEY, "kg:shenlun-hub:v1:errors");
  assert.equal(SHENLUN_HUB_PLAN_STORAGE_KEY, "kg:shenlun-hub:v1:plan");
});

test("errors：空态 / 坏 JSON / 坏 schema 回退为空态", () => {
  assert.deepEqual(parseShenlunHubErrors(null), emptyShenlunHubErrors());
  assert.deepEqual(parseShenlunHubErrors(""), emptyShenlunHubErrors());
  assert.deepEqual(parseShenlunHubErrors("{"), emptyShenlunHubErrors());
  assert.deepEqual(
    parseShenlunHubErrors('{"schemaVersion":2,"entries":{}}'),
    emptyShenlunHubErrors(),
  );
  assert.deepEqual(
    parseShenlunHubErrors('{"schemaVersion":1,"entries":[]}'),
    emptyShenlunHubErrors(),
  );
});

test("errors：坏条目逐条丢弃，有效记录保留", () => {
  const raw = JSON.stringify({
    schemaVersion: 1,
    entries: {
      "jiangsu-a-2025/q1/A1": {
        errorCode: "A1",
        cause: "material-reading",
        note: "漏采分点",
        occurrences: 2,
        firstAt: 10,
        lastAt: 20,
      },
      "jiangsu-a-2025/q1/B1": {
        errorCode: "",
        cause: null,
        note: "",
        occurrences: 1,
        firstAt: 1,
        lastAt: 1,
      },
      "jiangsu-a-2025/q1/C1": {
        errorCode: "C1",
        cause: "not-a-cause",
        note: "",
        occurrences: 0,
        firstAt: 1,
        lastAt: 1,
      },
    },
  });
  const parsed = parseShenlunHubErrors(raw);
  assert.deepEqual(Object.keys(parsed.entries), ["jiangsu-a-2025/q1/A1"]);
  assert.deepEqual(parsed.entries["jiangsu-a-2025/q1/A1"], {
    errorCode: "A1",
    cause: "material-reading",
    note: "漏采分点",
    occurrences: 2,
    firstAt: 10,
    lastAt: 20,
  });
});

test("errors：upsert 首次计数 1，复发累加且 firstAt 不变、输入不变", () => {
  const key = shenlunHubErrorKey("jiangsu-a-2025", "q1", "A1");
  const empty = emptyShenlunHubErrors();
  const first = upsertShenlunHubError(
    empty,
    key,
    { errorCode: "A1", cause: "material-reading", note: "漏采分点" },
    100,
  );
  assert.deepEqual(empty.entries, {});
  assert.deepEqual(first.entries[key], {
    errorCode: "A1",
    cause: "material-reading",
    note: "漏采分点",
    occurrences: 1,
    firstAt: 100,
    lastAt: 100,
  });

  const second = upsertShenlunHubError(
    first,
    key,
    { errorCode: "A1", cause: "method", note: "再看材料" },
    200,
  );
  assert.deepEqual(second.entries[key], {
    errorCode: "A1",
    cause: "method",
    note: "再看材料",
    occurrences: 2,
    firstAt: 100,
    lastAt: 200,
  });
  assert.equal(first.entries[key]?.occurrences, 1);
});

test("errors：record 首次=1，重复只改归因/备注不累加", () => {
  const key = shenlunHubErrorKey("jiangsu-a-2025", "q1", "A1");
  const empty = emptyShenlunHubErrors();
  const first = recordShenlunHubError(
    empty,
    key,
    { errorCode: "A1", cause: "material-reading", note: "漏点" },
    100,
  );
  assert.deepEqual(empty.entries, {});
  assert.deepEqual(first.entries[key], {
    errorCode: "A1",
    cause: "material-reading",
    note: "漏点",
    occurrences: 1,
    firstAt: 100,
    lastAt: 100,
  });

  const edited = recordShenlunHubError(
    first,
    key,
    { errorCode: "A1", cause: "method", note: "再看材料" },
    200,
  );
  assert.deepEqual(edited.entries[key], {
    errorCode: "A1",
    cause: "method",
    note: "再看材料",
    occurrences: 1,
    firstAt: 100,
    lastAt: 100,
  });
  assert.equal(first.entries[key]?.occurrences, 1);
  assert.equal(
    recordShenlunHubError(edited, key, { errorCode: "A1" }, 300),
    edited,
  );
});

test("errors：confirm 才累加；1 初现 / 2 复发 / >=3 顽固", () => {
  const key = shenlunHubErrorKey("jiangsu-a-2025", "q2", "C4");
  let store = recordShenlunHubError(
    emptyShenlunHubErrors(),
    key,
    { errorCode: "C4" },
    100,
  );
  assert.equal(store.entries[key]?.occurrences, 1);
  assert.equal(getShenlunHubErrorSeverity(1), "initial");

  store = confirmShenlunHubErrorRecurrence(store, key, 200);
  assert.equal(store.entries[key]?.occurrences, 2);
  assert.equal(store.entries[key]?.firstAt, 100);
  assert.equal(store.entries[key]?.lastAt, 200);
  assert.equal(getShenlunHubErrorSeverity(2), "recurring");

  store = confirmShenlunHubErrorRecurrence(store, key, 300);
  assert.equal(store.entries[key]?.occurrences, 3);
  assert.equal(getShenlunHubErrorSeverity(3), "stubborn");
  assert.equal(getShenlunHubErrorSeverity(9), "stubborn");
  assert.equal(
    confirmShenlunHubErrorRecurrence(store, "missing/key", 400),
    store,
  );
});

test("errors：update 只改元数据；缺记录 no-op", () => {
  const key = shenlunHubErrorKey("jiangsu-a-2025", "q1", "B2");
  const base = recordShenlunHubError(
    emptyShenlunHubErrors(),
    key,
    { errorCode: "B2", note: "原备注" },
    100,
  );
  const updated = updateShenlunHubErrorMetadata(base, key, {
    cause: "structure",
    note: "新备注",
  });
  assert.deepEqual(updated.entries[key], {
    errorCode: "B2",
    cause: "structure",
    note: "新备注",
    occurrences: 1,
    firstAt: 100,
    lastAt: 100,
  });
  assert.equal(
    updateShenlunHubErrorMetadata(updated, key, {
      cause: "structure",
      note: "新备注",
    }),
    updated,
  );
  assert.equal(
    updateShenlunHubErrorMetadata(updated, "missing/key", { note: "x" }),
    updated,
  );
});

test("errors：H2 在解析、record、upsert 三层都被拒绝", () => {
  const key = shenlunHubErrorKey("jiangsu-a-2025", "q4", "H2");
  const raw = JSON.stringify({
    schemaVersion: 1,
    entries: {
      [key]: {
        errorCode: "H2",
        cause: null,
        note: "",
        occurrences: 2,
        firstAt: 1,
        lastAt: 2,
      },
      "jiangsu-a-2025/q4/C4": {
        errorCode: "C4",
        cause: null,
        note: "",
        occurrences: 1,
        firstAt: 1,
        lastAt: 1,
      },
    },
  });
  const parsed = parseShenlunHubErrors(raw);
  assert.deepEqual(Object.keys(parsed.entries), ["jiangsu-a-2025/q4/C4"]);

  const empty = emptyShenlunHubErrors();
  assert.equal(
    recordShenlunHubError(empty, key, { errorCode: "H2" }, 10),
    empty,
  );
  assert.equal(
    upsertShenlunHubError(empty, key, { errorCode: "H2" }, 10),
    empty,
  );
});

test("errors：撤销后再勾选从 1 重新开始，不留复发次数", () => {
  const key = shenlunHubErrorKey("jiangsu-a-2025", "q1", "A1");
  let store = recordShenlunHubError(
    emptyShenlunHubErrors(),
    key,
    { errorCode: "A1" },
    100,
  );
  store = confirmShenlunHubErrorRecurrence(store, key, 200);
  store = confirmShenlunHubErrorRecurrence(store, key, 300);
  assert.equal(store.entries[key]?.occurrences, 3);

  store = removeShenlunHubError(store, key);
  assert.equal(store.entries[key], undefined);

  store = recordShenlunHubError(store, key, { errorCode: "A1" }, 400);
  assert.deepEqual(store.entries[key], {
    errorCode: "A1",
    cause: null,
    note: "",
    occurrences: 1,
    firstAt: 400,
    lastAt: 400,
  });
});

test("errors：remove 只删目标键，其他记录与输入不变", () => {
  const keyA = shenlunHubErrorKey("jiangsu-a-2025", "q1", "A1");
  const keyB = shenlunHubErrorKey("jiangsu-a-2025", "q2", "B2");
  const store = upsertShenlunHubError(
    upsertShenlunHubError(
      emptyShenlunHubErrors(),
      keyA,
      { errorCode: "A1" },
      10,
    ),
    keyB,
    { errorCode: "B2" },
    20,
  );
  const removed = removeShenlunHubError(store, keyA);
  assert.equal(removed.entries[keyA], undefined);
  assert.ok(removed.entries[keyB]);
  assert.ok(store.entries[keyA]);
  assert.equal(removeShenlunHubError(removed, keyA), removed);
});

test("errors：坏 key 与 key/errorCode 不一致会被丢弃", () => {
  const raw = JSON.stringify({
    schemaVersion: 1,
    entries: {
      "not-a-key": {
        errorCode: "A1",
        cause: null,
        note: "",
        occurrences: 1,
        firstAt: 1,
        lastAt: 1,
      },
      "jiangsu-a-2025/q1/B1": {
        errorCode: "A1",
        cause: null,
        note: "",
        occurrences: 1,
        firstAt: 1,
        lastAt: 1,
      },
      "jiangsu-a-2025/q1/A1": {
        errorCode: "A1",
        cause: null,
        note: "",
        occurrences: 1,
        firstAt: 1,
        lastAt: 1,
      },
    },
  });
  const parsed = parseShenlunHubErrors(raw);
  assert.deepEqual(Object.keys(parsed.entries), ["jiangsu-a-2025/q1/A1"]);
});

test("plan：非法周次 / 空 itemId 键会被丢弃", () => {
  const raw = JSON.stringify({
    schemaVersion: 1,
    completed: {
      "w1/slm-02": { completedAt: 10 },
      "w5/slm-03": { completedAt: 20 },
      "w2/": { completedAt: 30 },
      "w3/slm-07": { completedAt: 40 },
    },
  });
  const parsed = parseShenlunHubPlan(raw);
  assert.deepEqual(Object.keys(parsed.completed), ["w1/slm-02", "w3/slm-07"]);
});

test("plan：空态 / 坏 JSON / 坏 schema 回退为空态", () => {
  assert.deepEqual(parseShenlunHubPlan(null), emptyShenlunHubPlan());
  assert.deepEqual(parseShenlunHubPlan("{"), emptyShenlunHubPlan());
  assert.deepEqual(
    parseShenlunHubPlan('{"schemaVersion":2,"completed":{}}'),
    emptyShenlunHubPlan(),
  );
});

test("plan：坏条目丢弃，有效勾选保留", () => {
  const raw = JSON.stringify({
    schemaVersion: 1,
    completed: {
      "w1/slm-02": { completedAt: 10 },
      "w1/slm-03": { completedAt: "bad" },
      "w2/slm-06": {},
    },
  });
  const parsed = parseShenlunHubPlan(raw);
  assert.deepEqual(Object.keys(parsed.completed), ["w1/slm-02"]);
  assert.deepEqual(parsed.completed["w1/slm-02"], { completedAt: 10 });
});

test("plan：勾选/取消不可变，week 仅 1..4", () => {
  const key = shenlunHubPlanKey(1, "slm-02");
  const empty = emptyShenlunHubPlan();
  const done = setShenlunHubPlanItem(empty, 1, "slm-02", true, 100);
  assert.deepEqual(empty.completed, {});
  assert.deepEqual(done.completed[key], { completedAt: 100 });
  assert.equal(
    isShenlunHubPlanItemComplete(done, 1, "slm-02"),
    true,
  );
  assert.equal(
    isShenlunHubPlanItemComplete(done, 2, "slm-02"),
    false,
  );

  const undone = setShenlunHubPlanItem(done, 1, "slm-02", false, 200);
  assert.equal(undone.completed[key], undefined);
  assert.ok(done.completed[key]);

  const invalidWeek = setShenlunHubPlanItem(done, 5, "slm-02", true, 300);
  assert.equal(invalidWeek, done);
  const invalidWeekZero = setShenlunHubPlanItem(done, 0, "slm-02", true, 300);
  assert.equal(invalidWeekZero, done);
});

test("plan：按周与总计完成数", () => {
  let plan = emptyShenlunHubPlan();
  plan = setShenlunHubPlanItem(plan, 1, "slm-02", true, 10);
  plan = setShenlunHubPlanItem(plan, 1, "slm-06", true, 20);
  plan = setShenlunHubPlanItem(plan, 2, "slm-07", true, 30);
  assert.equal(countShenlunHubPlanCompleted(plan), 3);
  assert.equal(countShenlunHubPlanCompleted(plan, 1), 2);
  assert.equal(countShenlunHubPlanCompleted(plan, 2), 1);
  assert.equal(countShenlunHubPlanCompleted(plan, 3), 0);
});

test("errors：按 paperId 精确过滤，两省互不串记录", () => {
  let store = emptyShenlunHubErrors();
  store = recordShenlunHubError(
    store,
    shenlunHubErrorKey("jiangsu-a-2025", "q1", "A1"),
    { errorCode: "A1" },
    100,
  );
  store = recordShenlunHubError(
    store,
    shenlunHubErrorKey("zhejiang-a-2026", "q1", "A1"),
    { errorCode: "A1" },
    200,
  );
  store = recordShenlunHubError(
    store,
    shenlunHubErrorKey("zhejiang-a-2026", "q2", "C4"),
    { errorCode: "C4" },
    300,
  );

  assert.deepEqual(
    Object.keys(
      filterShenlunHubErrorsByPaper(store, "zhejiang-a-2026").entries,
    ).sort(),
    ["zhejiang-a-2026/q1/A1", "zhejiang-a-2026/q2/C4"],
  );
  assert.deepEqual(
    Object.keys(filterShenlunHubErrorsByPaper(store, "jiangsu-a-2025").entries),
    ["jiangsu-a-2025/q1/A1"],
  );
  assert.deepEqual(
    filterShenlunHubErrorsByPaper(store, "zhejiang-a-2025").entries,
    {},
    "同省不同年份也不得混入",
  );
  assert.equal(Object.keys(store.entries).length, 3, "过滤不修改原 store");
});
