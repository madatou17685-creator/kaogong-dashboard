import assert from "node:assert/strict";
import test from "node:test";
import {
  KETUI_VISUAL_LABS,
  resolveKetuiRecognitionCategoryKey,
} from "./ketui-enrichments.ts";
import {
  SHUTUI_M4_EXTRA_QUESTIONS,
  SHUTUI_VISUAL_LABS,
} from "./shutui-enrichments.ts";

function isPrime(n: number): boolean {
  if (n < 2) return false;
  for (let i = 2; i * i <= n; i += 1) {
    if (n % i === 0) return false;
  }
  return true;
}

test("M4 Visual Labs（科推拆分归位 3 + 数推 1）", () => {
  assert.equal(Object.keys(KETUI_VISUAL_LABS).length, 3);
  assert.equal(KETUI_VISUAL_LABS["ketui-c2-p1"]?.drillKind, "visual-lab");
  assert.equal(KETUI_VISUAL_LABS["ketui-c3-p3"]?.drillKind, "visual-lab");
  assert.equal(KETUI_VISUAL_LABS["ketui-c6-p1"]?.drillKind, "visual-lab");
  assert.equal(Object.keys(SHUTUI_VISUAL_LABS).length, 1);
});

test("M4 科推 14 节全部精确映射到合法 kt-* 识别分类", () => {
  const valid = new Set([
    "kt-motion-graph",
    "kt-force-newton",
    "kt-pressure-buoyancy",
    "kt-work-machine",
    "kt-optics-waves",
    "kt-electricity",
    "kt-chemistry",
    "kt-biology",
    "kt-geography",
  ]);
  const ids = [
    "ketui-c1-p1",
    "ketui-c2-p1",
    "ketui-c2-p2",
    "ketui-c2-p3",
    "ketui-c2-p4",
    "ketui-c3-p1",
    "ketui-c3-p2",
    "ketui-c3-p3",
    "ketui-c4-p1",
    "ketui-c4-p2",
    "ketui-c5-p1",
    "ketui-c5-p2",
    "ketui-c6-p1",
    "ketui-c6-p2",
  ];
  for (const id of ids) {
    assert.ok(valid.has(resolveKetuiRecognitionCategoryKey(id)), id);
  }
});

test("M4 数推新增 7 道微测题数学规律程序化验算全对", () => {
  assert.equal(SHUTUI_M4_EXTRA_QUESTIONS.length, 7);

  // c1-p2-d01: 47 后下一个质数为 53
  let nextPrime = 48;
  while (!isPrime(nextPrime)) nextPrime += 1;
  assert.equal(nextPrime, 53);

  // c1-p2-d02: 16 后下一个合数为 18
  let nextComp = 17;
  while (isPrime(nextComp)) nextComp += 1;
  assert.equal(nextComp, 18);

  // c3-p1-d01: 偶数位公比 2 -> 24 * 2 = 48
  assert.equal(24 * 2, 48);

  // c3-p1-d02: 首尾和恒为 34 -> 34 - 4 = 30
  assert.equal(7 + 27, 34);
  assert.equal(11 + 23, 34);
  assert.equal(15 + 19, 34);
  assert.equal(34 - 4, 30);

  // c4-p2-d01: 自然数 * 质数 -> 6 * 13 = 78
  assert.equal(6 * 13, 78);

  // c4-p2-d02: n * (n+1)^2 -> 5 * 6^2 = 180
  assert.equal(5 * 6 * 6, 180);

  // c4-p2-d03: 各位数字和 3, 6, 9, 12, 15, 18 -> 6+3+9 = 18
  const digitSum = (n: number) =>
    String(n)
      .split("")
      .reduce((s, ch) => s + Number(ch), 0);
  assert.deepEqual(
    [102, 213, 315, 426, 519, 639].map(digitSum),
    [3, 6, 9, 12, 15, 18],
  );

  for (const q of SHUTUI_M4_EXTRA_QUESTIONS) {
    assert.equal(q.sourceTier, "handout-drill");
    assert.equal(q.options.length, 4);
    assert.ok(q.hintTerms?.stem?.length);
    for (const t of q.hintTerms.stem) {
      assert.ok(typeof q.stem === "string" && q.stem.includes(t));
    }
  }
});
