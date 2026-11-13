import test from "node:test";
import assert from "node:assert/strict";
import { toLoadFailure } from "./load-failure.ts";

function coded(message: string, code: string): Error {
  return Object.assign(new Error(message), { code });
}

test("NoActiveBlueprintError 归为 blueprint-missing", () => {
  assert.deepEqual(
    toLoadFailure(coded("未找到 active 蓝图", "NO_ACTIVE_BLUEPRINT")),
    {
      ok: false,
      kind: "blueprint-missing",
      detail: "未找到 active 蓝图",
    },
  );
});

test("旧实例只有 name 也能识别", () => {
  const error = new Error("未找到 active 蓝图");
  error.name = "NoActiveBlueprintError";
  assert.equal(toLoadFailure(error).kind, "blueprint-missing");
});

test("DbUnavailableError 归为 db-unavailable", () => {
  assert.equal(
    toLoadFailure(coded("数据库无法打开", "DB_UNAVAILABLE")).kind,
    "db-unavailable",
  );
  const legacy = new Error("数据库不存在");
  legacy.name = "DbUnavailableError";
  assert.equal(toLoadFailure(legacy).kind, "db-unavailable");
});

test("普通查询错误不被伪装成空态", () => {
  assert.equal(toLoadFailure(new Error("no such column")).kind, "query-error");
  assert.equal(toLoadFailure("boom").kind, "query-error");
  assert.equal(toLoadFailure("boom").detail, "boom");
});
