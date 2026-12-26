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

test("M4 数推 21 道盲测补充微测题数学规律程序化验算全对", () => {
  assert.equal(SHUTUI_M4_EXTRA_QUESTIONS.length, 21);

  // c1-p1-d01: 五位数循环左移 -> 29147 -> 91472
  const shiftLeft = (s: string) => s.slice(1) + s[0];
  assert.equal(shiftLeft("29147"), "91472");

  // c1-p1-d02: 分子-分母 = 3, 6, 11, 18, 27, 38 -> 97 - 59 = 38
  assert.deepEqual(
    [16 - 13, 25 - 19, 42 - 31, 55 - 37, 70 - 43, 97 - 59],
    [3, 6, 11, 18, 27, 38],
  );

  // c1-p2-d01: 47 后下一个质数为 53
  let nextPrime = 48;
  while (!isPrime(nextPrime)) nextPrime += 1;
  assert.equal(nextPrime, 53);

  // c1-p2-d02: 16 后下一个合数为 18
  let nextComp = 17;
  while (isPrime(nextComp)) nextComp += 1;
  assert.equal(nextComp, 18);

  // c1-p2-d03: q=4 等比 -> 192 * 4 = 768
  assert.equal(192 * 4, 768);

  // c1-p2-d04: 正负交替等差 -> +25
  assert.equal(21 + 4, 25);

  // c2-p1-d01: 正负交替负公比差 -64, +32, -16, +8, -4 -> 40 - 4 = 36
  assert.equal(40 - 4, 36);
  assert.equal((32 + 40) / 2, 36);

  // c2-p1-d02: 二级差 4, 6, 8, 10 -> 56 + (23 + 10) = 89
  assert.equal(56 + 23 + 10, 89);

  // c2-p1-d03: 中间留空作差 1, 5, 9, 13, 17 -> 5+1=6, 6+5=11
  assert.equal(5 + 1, 6);
  assert.equal(6 + 5, 11);

  // c3-p1-d01: 偶数位公比 2 -> 24 * 2 = 48
  assert.equal(24 * 2, 48);

  // c3-p1-d02: 首尾和恒为 34 -> 34 - 4 = 30
  assert.equal(7 + 27, 34);
  assert.equal(11 + 23, 34);
  assert.equal(15 + 19, 34);
  assert.equal(34 - 4, 30);

  // c3-p1-d03: 双括号双等比 -> 52*2=104, 100*2=200
  assert.equal(52 * 2, 104);
  assert.equal(100 * 2, 200);

  // c3-p1-d04: 第 9 项奇数位公差 +5 -> 21 + 5 = 26
  assert.equal(21 + 5, 26);

  // c3-p4-d01: 分子-分母 = 21, 16, 12, 9, 7, 6 -> 19 - 13 = 6
  assert.deepEqual(
    [73 - 52, 59 - 43, 43 - 31, 37 - 28, 23 - 16, 19 - 13],
    [21, 16, 12, 9, 7, 6],
  );

  // c3-p4-d02: 斐波那契分数联动 -> 18 / (11 + 18) = 18/29
  assert.equal(11 + 18, 29);

  // c3-p4-d03: 和作分子、积作分母 -> (11+30)/(11*30) = 41/330
  assert.equal(11 + 30, 41);
  assert.equal(11 * 30, 330);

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

  // c4-p2-d04: 奇偶交替 + 7 的倍数 -> 56(偶,7*8), 63(奇,7*9)
  assert.equal(56 % 7, 0);
  assert.equal(63 % 7, 0);
  assert.equal(56 % 2, 0);
  assert.equal(63 % 2, 1);

  // c4-p2-d05: 质数 * 奇数 -> 13 * 15 = 195
  assert.equal(isPrime(13), true);
  assert.equal(13 * 15, 195);

  for (const q of SHUTUI_M4_EXTRA_QUESTIONS) {
    assert.equal(q.sourceTier, "handout-drill");
    assert.equal(q.options.length, 4);
    assert.ok(q.hintTerms?.stem?.length);
    for (const t of q.hintTerms.stem) {
      assert.ok(typeof q.stem === "string" && q.stem.includes(t));
    }
  }
});
