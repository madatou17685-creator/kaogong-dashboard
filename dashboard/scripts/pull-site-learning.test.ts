import assert from "node:assert/strict";
import test from "node:test";
import {
  CORE_BACKUP_KEYS,
  deriveSiteUrl,
  parseLearningExport,
} from "./pull-site-learning.ts";

function validPayload(): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    schemaVersion: 3,
    exportedAt: "2026-11-27T12:00:00.000Z",
  };
  for (const key of CORE_BACKUP_KEYS) payload[key] = [];
  return payload;
}

test("parseLearningExport: 接受核心表齐全的 v3 导出并补空可选表", () => {
  const parsed = parseLearningExport(validPayload());
  assert.equal(parsed.schemaVersion, 3);
  assert.equal(parsed.exportedAt, "2026-11-27T12:00:00.000Z");
  assert.equal(parsed.counts.courseMeta, 0);
  assert.equal(parsed.counts.shenlunAttempts, 0);
  assert.deepEqual(parsed.payload.shenlunAttempts, []);
});

test("parseLearningExport: 保留已有可选表计数", () => {
  const payload = validPayload();
  payload.shenlunAttempts = [{ id: 1 }, { id: 2 }];
  const parsed = parseLearningExport(payload);
  assert.equal(parsed.counts.shenlunAttempts, 2);
});

test("parseLearningExport: 拒绝非对象、无 schemaVersion、核心表非数组", () => {
  assert.throws(() => parseLearningExport(null), /JSON 对象/);
  assert.throws(() => parseLearningExport([]), /JSON 对象/);
  assert.throws(
    () => parseLearningExport({ ...validPayload(), schemaVersion: 0 }),
    /schemaVersion/,
  );
  const missing = validPayload();
  delete missing.lessonProgress;
  assert.throws(() => parseLearningExport(missing), /lessonProgress/);
  assert.throws(
    () => parseLearningExport({ ...validPayload(), userNotes: {} }),
    /userNotes/,
  );
  assert.throws(
    () => parseLearningExport({ ...validPayload(), shenlunPrefs: "x" }),
    /shenlunPrefs/,
  );
});

test("deriveSiteUrl: 只接受合法 domainLabel", () => {
  assert.equal(
    deriveSiteUrl("kaogong-dashboard-4igr"),
    "https://kaogong-dashboard-4igr.zai-ai.site",
  );
  assert.throws(() => deriveSiteUrl("ab"), /不合法/);
  assert.throws(() => deriveSiteUrl("bad_label"), /不合法/);
  assert.throws(() => deriveSiteUrl("a/b"), /不合法/);
});
