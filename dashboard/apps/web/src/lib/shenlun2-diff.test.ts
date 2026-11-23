import assert from "node:assert/strict";
import test from "node:test";
import { diffShenlunDrafts } from "./shenlun2-diff.ts";

test("diffShenlunDrafts computes Chinese character edits and charDelta", () => {
  const before = "南京推出沉浸体验项目，吸引了非常多的年轻市民和游客前来参观游玩。";
  const after = "南京打造沉浸展陈，吸引年轻人重读经典。";
  const res = diffShenlunDrafts(before, after);

  assert.equal(res.beforeChars, before.length);
  assert.equal(res.afterChars, after.length);
  assert.equal(res.charDelta, after.length - before.length);
  assert.ok(res.charDelta < 0);
  assert.ok(res.deletedChars > 0);
  assert.ok(res.insertedChars > 0);

  // Reconstructing before and after from segments must be lossless
  const rebuiltBefore = res.segments
    .filter((s) => s.kind !== "insert")
    .map((s) => s.text)
    .join("");
  const rebuiltAfter = res.segments
    .filter((s) => s.kind !== "delete")
    .map((s) => s.text)
    .join("");
  assert.equal(rebuiltBefore, before);
  assert.equal(rebuiltAfter, after);
});

test("diffShenlunDrafts handles identical and empty texts", () => {
  const same = diffShenlunDrafts("一字未改。", "一字未改。");
  assert.equal(same.charDelta, 0);
  assert.equal(same.insertedChars, 0);
  assert.equal(same.deletedChars, 0);
  assert.equal(same.segments.length, 1);
  assert.equal(same.segments[0]?.kind, "equal");

  const empty = diffShenlunDrafts("", "新增内容");
  assert.equal(empty.beforeChars, 0);
  assert.equal(empty.afterChars, 4);
  assert.equal(empty.insertedChars, 4);
});
