import test from "node:test";
import assert from "node:assert/strict";
import { buildTutorialProgressExport } from "./tutorial-progress-export.ts";
import {
  emptyShenlunProgress,
  setShenlunDraft,
} from "./shenlun-learning.ts";
import { emptyDrillProgress } from "./tutorial-drill.ts";

test("导出信封把教程与申论分命名空间，保留申论草稿", () => {
  const progress = setShenlunDraft(
    emptyShenlunProgress(),
    "jiangsu-a-2025/q1",
    "TEST 申论草稿",
    1_000,
    { startedAt: 1_000, mode: "retest" },
  );
  const exported = buildTutorialProgressExport({
    tutorials: { ziliaofenxi: { schemaVersion: 1 } },
    drills: { tuxing: emptyDrillProgress() },
    shenlun: {
      storageKey: "kg:shenlun:v1",
      progress,
      error: null,
    },
    exportedAt: "2026-11-02T00:00:00.000Z",
  });
  assert.equal(exported.schemaVersion, 2);
  assert.deepEqual(exported.tutorials, {
    ziliaofenxi: { schemaVersion: 1 },
  });
  assert.deepEqual(exported.drills, { tuxing: emptyDrillProgress() });
  const shenlun = exported.shenlun as {
    storageKey: string;
    progress: typeof progress;
  };
  assert.equal(shenlun.storageKey, "kg:shenlun:v1");
  assert.equal(
    shenlun.progress.drafts["jiangsu-a-2025/q1"]?.text,
    "TEST 申论草稿",
  );
  assert.equal(
    shenlun.progress.drafts["jiangsu-a-2025/q1"]?.mode,
    "retest",
  );
});

test("不包含申论时 shenlun 明确为 null，不伪造记录", () => {
  const exported = buildTutorialProgressExport({
    tutorials: { ziliaofenxi: {} },
    drills: {},
    shenlun: null,
    exportedAt: "2026-11-02T00:00:00.000Z",
  });
  assert.equal(exported.shenlun, null);
  assert.deepEqual(exported.drills, {});
});
