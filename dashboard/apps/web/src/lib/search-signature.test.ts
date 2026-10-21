import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSearchSignature,
  searchSignatureChanged,
  type SearchSignatureInput,
} from "./search-signature.ts";

const base: SearchSignatureInput = {
  manifestFetchedAt: "2026-10-21T11:36:03.142Z",
  pageCount: 42,
  fileCount: 42,
  outlineMtimeMs: 1000,
  pagesDirMtimeMs: 2000,
};

test("相同输入签名稳定", () => {
  assert.equal(buildSearchSignature(base), buildSearchSignature({ ...base }));
  assert.equal(searchSignatureChanged(buildSearchSignature(base), buildSearchSignature(base)), false);
});

test("manifest.fetchedAt 变化会失效", () => {
  const next = buildSearchSignature({ ...base, manifestFetchedAt: "2026-10-22T00:00:00.000Z" });
  assert.equal(searchSignatureChanged(buildSearchSignature(base), next), true);
});

test("页数变化会失效", () => {
  const next = buildSearchSignature({ ...base, pageCount: 43 });
  assert.equal(searchSignatureChanged(buildSearchSignature(base), next), true);
});

test("文件数变化会失效", () => {
  const next = buildSearchSignature({ ...base, fileCount: 41 });
  assert.equal(searchSignatureChanged(buildSearchSignature(base), next), true);
});

test("mtime 变化会失效", () => {
  const next = buildSearchSignature({ ...base, pagesDirMtimeMs: 2001 });
  assert.equal(searchSignatureChanged(buildSearchSignature(base), next), true);
});

test("manifest 缺失时用 none 占位", () => {
  const signature = buildSearchSignature({ ...base, manifestFetchedAt: null });
  assert.ok(signature.startsWith("none|42|42|"));
});
