import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  SUANS_DASHBOARD_ROOT,
  readSuansuanBank,
  validateSuansuanBank,
} from "./bank.ts";

test("SUANS_DASHBOARD_ROOT 由 import.meta.url 向上三级得到 dashboard/", () => {
  assert.equal(path.basename(SUANS_DASHBOARD_ROOT), "dashboard");
  assert.ok(
    existsSync(path.join(SUANS_DASHBOARD_ROOT, "packages", "suansuan", "package.json")),
  );
  assert.ok(existsSync(path.join(SUANS_DASHBOARD_ROOT, "package.json")));
});

test("readSuansuanBank() 默认在 dashboard/content/suansuan 下找题库", () => {
  const result = readSuansuanBank();
  assert.equal(
    result.bankPath,
    path.join(SUANS_DASHBOARD_ROOT, "content", "suansuan", "bank.json"),
  );
  assert.equal(
    result.manifestPath,
    path.join(SUANS_DASHBOARD_ROOT, "content", "suansuan", "manifest.json"),
  );
  if (existsSync(result.bankPath)) {
    assert.equal(result.error, null);
    assert.notEqual(result.bank, null);
    assert.equal(result.bank?.questions.length, 1316);
    assert.notEqual(result.manifest, null);
  } else {
    assert.equal(result.bank, null);
    assert.match(result.error ?? "", /题库尚未生成/);
    assert.match(result.error ?? "", /suansuan:build/);
  }
});

test("root 参数覆盖默认值，缺失时返回可执行的构建提示", () => {
  const root = path.join("/tmp", "kg-suansuan-missing-root");
  const result = readSuansuanBank(root);
  assert.equal(
    result.bankPath,
    path.join(root, "content", "suansuan", "bank.json"),
  );
  assert.equal(result.bank, null);
  assert.match(result.error ?? "", /题库尚未生成/);
  assert.match(result.error ?? "", /suansuan:build/);
});

test("validateSuansuanBank 拒绝坏 schema", () => {
  assert.throws(
    () =>
      validateSuansuanBank({
        schemaVersion: 2,
        source: { label: "x", generatedAt: "2026-11-02T00:00:00.000Z", files: [] },
        questions: [],
      }),
    /schemaVersion/,
  );
});
