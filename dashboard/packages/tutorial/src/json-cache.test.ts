import assert from "node:assert/strict";
import { mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { clearJsonCache, readJsonCached, readValidatedJsonCached } from "./json-cache.ts";

test("readValidatedJsonCached: 命中 mtimeMs+size 缓存，改动失效，删除返回 missing", () => {
  clearJsonCache();
  const dir = mkdtempSync(path.join(tmpdir(), "kg-json-cache-"));
  const file = path.join(dir, "sample.json");

  try {
    let validateCalls = 0;
    const validate = (raw: unknown) => {
      validateCalls += 1;
      if (typeof raw === "object" && raw !== null && "v" in raw) {
        return { ok: true as const, value: raw as { v: number } };
      }
      return { ok: false as const, error: "bad" };
    };

    writeFileSync(file, JSON.stringify({ v: 1 }), "utf8");
    const r1 = readValidatedJsonCached(file, validate);
    const r2 = readValidatedJsonCached(file, validate);
    assert.equal(r1.kind, "ok");
    assert.equal(r2.kind, "ok");
    if (r1.kind === "ok" && r2.kind === "ok") {
      assert.equal(r1.value, r2.value);
    }
    assert.equal(validateCalls, 1);

    // 改变文件大小和 mtime，缓存应自动失效并重新校验
    writeFileSync(file, JSON.stringify({ v: 2, padded: "abcdef" }), "utf8");
    const r3 = readValidatedJsonCached(file, validate);
    assert.equal(r3.kind, "ok");
    if (r3.kind === "ok") assert.equal(r3.value.v, 2);
    assert.equal(validateCalls, 2);

    unlinkSync(file);
    assert.equal(readValidatedJsonCached(file, validate).kind, "missing");
    assert.equal(readJsonCached(file), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    clearJsonCache();
  }
});
