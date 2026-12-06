import assert from "node:assert/strict";
import test from "node:test";
import {
  isLearningWritable,
  isLearningWriteBlocked,
  isReadonlySite,
} from "./readonly-site.ts";

test("isReadonlySite: 仅在 KG_READONLY_SITE 为 1/true 时启用只读守卫", () => {
  assert.equal(isReadonlySite({}), false);
  assert.equal(isReadonlySite({ KG_READONLY_SITE: "0" }), false);
  assert.equal(isReadonlySite({ KG_READONLY_SITE: "false" }), false);
  assert.equal(isReadonlySite({ KG_READONLY_SITE: "1" }), true);
  assert.equal(isReadonlySite({ KG_READONLY_SITE: " 1 " }), true);
  assert.equal(isReadonlySite({ KG_READONLY_SITE: "true" }), true);
  assert.equal(isReadonlySite({ KG_READONLY_SITE: "TRUE" }), true);
});

test("isLearningWritable: 仅在 KG_ALLOW_LEARNING_WRITES 为 1/true 时放行", () => {
  assert.equal(isLearningWritable({}), false);
  assert.equal(isLearningWritable({ KG_ALLOW_LEARNING_WRITES: "0" }), false);
  assert.equal(isLearningWritable({ KG_ALLOW_LEARNING_WRITES: "false" }), false);
  assert.equal(isLearningWritable({ KG_ALLOW_LEARNING_WRITES: "1" }), true);
  assert.equal(
    isLearningWritable({ KG_ALLOW_LEARNING_WRITES: " true " }),
    true,
  );
});

test("isLearningWriteBlocked: 本机永不拦截，只读站只有显式放行 learning.db 才可写", () => {
  // 本机（未设置 KG_READONLY_SITE）：无论 learning 开关如何都可写
  assert.equal(isLearningWriteBlocked({}), false);
  assert.equal(
    isLearningWriteBlocked({ KG_ALLOW_LEARNING_WRITES: "1" }),
    false,
  );

  // 只读站默认拦截
  assert.equal(isLearningWriteBlocked({ KG_READONLY_SITE: "1" }), true);
  assert.equal(
    isLearningWriteBlocked({
      KG_READONLY_SITE: "1",
      KG_ALLOW_LEARNING_WRITES: "0",
    }),
    true,
  );

  // 只读站 + 显式放行 learning.db：仅学习记录可写
  assert.equal(
    isLearningWriteBlocked({
      KG_READONLY_SITE: "1",
      KG_ALLOW_LEARNING_WRITES: "1",
    }),
    false,
  );
});
