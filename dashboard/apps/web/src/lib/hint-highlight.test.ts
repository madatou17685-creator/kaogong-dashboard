import assert from "node:assert/strict";
import test from "node:test";
import { isMarkerActive, splitHighlight } from "./hint-highlight.ts";

test("无术语时原样返回", () => {
  assert.deepEqual(splitHighlight("266.1", []), [{ text: "266.1", hit: false }]);
});

test("命中一次：数字前后切分", () => {
  assert.deepEqual(splitHighlight("现期值 266.1 万元", ["266.1"]), [
    { text: "现期值 ", hit: false },
    { text: "266.1", hit: true },
    { text: " 万元", hit: false },
  ]);
});

test("同一文本多次命中", () => {
  assert.deepEqual(splitHighlight("266.1 与 266.1", ["266.1"]), [
    { text: "266.1", hit: true },
    { text: " 与 ", hit: false },
    { text: "266.1", hit: true },
  ]);
});

test("重叠术语合并，不重复切分", () => {
  assert.deepEqual(splitHighlight("abcd", ["abc", "bcd"]), [
    { text: "abcd", hit: true },
  ]);
});

test("无命中时整段未命中", () => {
  assert.deepEqual(splitHighlight("汽车销量", ["266.1"]), [
    { text: "汽车销量", hit: false },
  ]);
});

test("中文术语可命中", () => {
  assert.deepEqual(splitHighlight("汽车销量为", ["汽车"]), [
    { text: "汽车", hit: true },
    { text: "销量为", hit: false },
  ]);
});

test("marker 激活：两边都缺省时不激活", () => {
  assert.equal(isMarkerActive(undefined, undefined), false);
  assert.equal(isMarkerActive(null, undefined), false);
  assert.equal(isMarkerActive(undefined, "m1"), false);
});

test("marker 激活：id 相同才激活", () => {
  assert.equal(isMarkerActive("m1", "m1"), true);
  assert.equal(isMarkerActive("m1", "m2"), false);
});
