import test from "node:test";
import assert from "node:assert/strict";
import { ZLX_LESSONS } from "./course.ts";
import { isBlockOfType } from "../raw-types.ts";

function findQuestion(id: string) {
  for (const lesson of ZLX_LESSONS) {
    for (const block of lesson.page.blocks) {
      if (isBlockOfType(block, "example-reveal") && block.id === id) {
        return block;
      }
    }
  }
  return null;
}

test("1.2 核心概念与统计术语：5 道精编题数学验算", () => {
  // q1: 6.8 + 1.4 = 8.2%, 28.4 - 1.5 = 26.9%
  const q1 = findQuestion("zlx-c1-p2-q1");
  assert.ok(q1);
  assert.equal(q1.answer, "B");
  assert.equal((6.8 + 1.4).toFixed(1), "8.2");
  assert.equal((28.4 - 1.5).toFixed(1), "26.9");

  // q2: -8.4 - 2.6 = -11.0%, -5.2 - 1.8 = -7.0%
  const q2 = findQuestion("zlx-c1-p2-q2");
  assert.ok(q2);
  assert.equal(q2.answer, "D");
  assert.equal((-8.4 - 2.6).toFixed(1), "-11.0");
  assert.equal((-5.2 - 1.8).toFixed(1), "-7.0");

  // q3: 9.6 - 7.2 = 2.4pp
  const q3 = findQuestion("zlx-c1-p2-q3");
  assert.ok(q3);
  assert.equal(q3.answer, "A");
  assert.equal((9.6 - 7.2).toFixed(1), "2.4");

  // q4: 120 * 2^2 * 1.2 = 576
  const q4 = findQuestion("zlx-c1-p2-q4");
  assert.ok(q4);
  assert.equal(q4.answer, "C");
  assert.equal(120 * 2 ** 2 * 1.2, 576);

  // q5: surplus = 4800 - 3200 = 1600; contrib = 320 / (4800 - 4000) = 40.0%
  const q5 = findQuestion("zlx-c1-p2-q5");
  assert.ok(q5);
  assert.equal(q5.answer, "B");
  assert.equal(4800 - 3200, 1600);
  assert.equal((320 / (4800 - 4000)) * 100, 40);
});

test("6.3 统计图读图排雷：2 道 SVG 读图题数学验算", () => {
  // q28: 2022..2025 increments: 630, 773, 672, 941 -> max is 2025 (941)
  const q28 = findQuestion("zlx-c6-q28");
  assert.ok(q28);
  assert.equal(q28.answer, "B");
  const inc22 = 4830 - 4200;
  const inc23 = 5603 - 4830;
  const inc24 = 6275 - 5603;
  const inc25 = 7216 - 6275;
  assert.equal(Math.max(inc22, inc23, inc24, inc25), inc25);
  assert.ok((5603 - 4200) / 4200 > 0.3);

  // q29: 750 / 450 = 1.6667; (550 - 450) / 450 = 22.22%
  const q29 = findQuestion("zlx-c6-q29");
  assert.ok(q29);
  assert.equal(q29.answer, "A");
  assert.equal((750 / 450).toFixed(2), "1.67");
  assert.equal((((550 - 450) / 450) * 100).toFixed(1), "22.2");
});

test("7.1 平均数全覆盖：5 道精编题数学验算", () => {
  // q5: 416e8 / 3200e4 = 1300
  const q5 = findQuestion("c7p1-q5");
  assert.ok(q5);
  assert.equal(q5.answer, "B");
  assert.equal(416e8 / 3200e4, 1300);

  // q6: (1440 / 180) * 1.25 / 1.20 = 8.333...
  const q6 = findQuestion("c7p1-q6");
  assert.ok(q6);
  assert.equal(q6.answer, "C");
  assert.equal(((1440 / 180) * (1.25 / 1.2)).toFixed(2), "8.33");

  // q7: (-12 < -8), (-5 > -10), (-15 == -15), (-6 > -14) => 2 stores
  const q7 = findQuestion("c7p1-q7");
  assert.ok(q7);
  assert.equal(q7.answer, "B");
  const risingCount = [
    [-12, -8],
    [-5, -10],
    [-15, -15],
    [-6, -14],
  ].filter(([a, b]) => a! > b!).length;
  assert.equal(risingCount, 2);

  // q8: (12 - (-4)) / (1 - 0.04) = 16.6667%
  const q8 = findQuestion("c7p1-q8");
  assert.ok(q8);
  assert.equal(q8.answer, "D");
  assert.equal((((12 - -4) / 0.96)).toFixed(1), "16.7");

  // q9: (64.8e4 / 12) * (0.08 - 0.20) / 1.08 = -0.60 万元
  const q9 = findQuestion("c7p1-q9");
  assert.ok(q9);
  assert.equal(q9.answer, "B");
  const avg = 64.8e4 / 12e4; // 5.4 万元/户
  const diff = (avg * (0.08 - 0.2)) / 1.08;
  assert.equal(diff.toFixed(2), "-0.60");
});

test("8.1 综合分析双栏成套实战（2 套 10 题）数学验算", () => {
  // Set 1
  const s1q1 = findQuestion("zlx-c8-s1-q1");
  assert.equal(s1q1?.answer, "B");
  assert.ok(Math.abs(16800 / 1.12 - 15000) < 1e-9);

  const s1q2 = findQuestion("zlx-c8-s1-q2");
  assert.equal(s1q2?.answer, "D");
  const curProp = (16800 / 84000) * 100;
  const baseProp = (15000 / (84000 / 1.05)) * 100;
  assert.equal((curProp - baseProp).toFixed(2), "1.25");

  const s1q3 = findQuestion("zlx-c8-s1-q3");
  assert.equal(s1q3?.answer, "A");
  assert.equal((((12 - 8) / 1.08)).toFixed(1), "3.7");

  const s1q4 = findQuestion("zlx-c8-s1-q4");
  assert.equal(s1q4?.answer, "C");
  const incSoft = 6900 - 6900 / 1.15;
  const incAi = 3600 - 3600 / 1.2;
  const incIc = 9900 - 9900 / 1.1;
  const incDig = 3600 - 3600 / 0.9;
  assert.equal(Math.round(incSoft), 900);
  assert.equal(Math.round(incAi), 600);
  assert.equal(Math.round(incIc), 900);
  assert.equal(Math.round(incDig), -400);
  assert.equal(Math.round(incSoft + incAi + incIc + incDig), 2000);

  const s1q5 = findQuestion("zlx-c8-s1-q5");
  assert.equal(s1q5?.answer, "C");
  const baseTotal = 6900 / 1.15 + 3600 / 1.2 + 9900 / 1.1 + 3600 / 0.9;
  assert.equal(Math.round(baseTotal), 22000);
  assert.ok(0.2 > 2000 / baseTotal); // AI 20% > total 9.09% -> share rose

  // Set 2
  const s2q1 = findQuestion("zlx-c8-s2-q1");
  assert.equal(s2q1?.answer, "A");
  const rInterval = -0.04 + 0.1 + -0.04 * 0.1;
  assert.equal((rInterval * 100).toFixed(1), "5.6");
  assert.equal((((158.4 - 150.0) / 150.0) * 100).toFixed(1), "5.6");

  const s2q2 = findQuestion("zlx-c8-s2-q2");
  assert.equal(s2q2?.answer, "B");
  const evRatio = (0.1 - 0.04) / (0.14 - 0.04); // (10-4) / ((14-10)+(10-4)) = 6/10 = 0.6
  assert.equal((144.0 * evRatio).toFixed(1), "86.4");
  assert.equal((86.4 * 1.14 + 57.6 * 1.04).toFixed(1), "158.4");

  const s2q3 = findQuestion("zlx-c8-s2-q3");
  assert.equal(s2q3?.answer, "A");
  const exp2024 = 39.6 / 1.32;
  assert.equal(exp2024.toFixed(1), "30.0");
  assert.equal(((exp2024 / 144.0) * 100).toFixed(1), "20.8");

  const s2q4 = findQuestion("zlx-c8-s2-q4");
  assert.equal(s2q4?.answer, "B");
  const cagr = ((158.4 / 80.0) ** (1 / 5) - 1) * 100;
  assert.equal(cagr.toFixed(1), "14.6");

  const s2q5 = findQuestion("zlx-c8-s2-q5");
  assert.equal(s2q5?.answer, "D");
  assert.equal(6336e8 / 158.4e4 / 1e4, 40); // 40 万元
  assert.equal((39.6 / 158.4) * 100 - (30.0 / 144.0) * 100 > 4.1, true); // +4.17pp
  assert.equal((-4.0 - 2.5).toFixed(1), "-6.5"); // -6.5%
  assert.ok(rInterval < 0.1); // 5.6% < 10%, so D is false
});

test("2.3 c2-p3-calc11 独立等比放缩题数学验算", () => {
  const val = (724 / 612 - 581 / 598) * 100;
  assert.equal(val.toFixed(2), "21.14");
});

function findCalcInput(id: string) {
  for (const lesson of ZLX_LESSONS) {
    for (const block of lesson.page.blocks) {
      if (isBlockOfType(block, "calc-input") && block.id === id) {
        return block;
      }
    }
  }
  return null;
}

test("Round 2 · 1.2 微考点补强（3 题）数学验算", () => {
  const q6 = findQuestion("zlx-c1-p2-q6");
  assert.equal(q6?.answer, "A");
  assert.equal(6480 - 4200, 2280);
  assert.equal(6480 - 5680, 800);

  const q7 = findQuestion("zlx-c1-p2-q7");
  assert.equal(q7?.answer, "B");
  assert.equal(50 * 29 - 50 * 28, 50);
  assert.equal((((29 - 28) / 28) * 100).toFixed(1), "3.6");

  const q8 = findQuestion("zlx-c1-p2-q8");
  assert.equal(q8?.answer, "D");
  assert.equal(((2450 / 2500) * 100).toFixed(1), "98.0");
  assert.equal(((160 / 2000) * 100).toFixed(1), "8.0");
});

test("Round 2 · 6.3 统计图读图排雷（4 道新增 SVG 题）数学验算", () => {
  const q30 = findQuestion("zlx-c6-q30");
  assert.equal(q30?.answer, "A");
  assert.equal(((1.8 / (18.0 + 4.2 + 1.8)) * 100).toFixed(1), "7.5");
  assert.equal(Math.max(2.0, 2.4, 2.0, 1.8), 2.4);

  const q31 = findQuestion("zlx-c6-q31");
  assert.equal(q31?.answer, "C");
  const posMonths = [-12.4, -9.8, -6.2, -3.5, 1.8, 4.6].filter((r) => r > 0).length;
  assert.equal(posMonths, 2);

  const q32 = findQuestion("zlx-c6-q32");
  assert.equal(q32?.answer, "B");
  assert.equal(Math.round(500 * (0.27 + 0.18 - 0.38)), 35);

  const q33 = findQuestion("zlx-c6-q33");
  assert.equal(q33?.answer, "A");
  const m3 = 1180 - 740;
  const m4 = 1590 - 1180;
  const m5 = 2100 - 1590;
  assert.equal(Math.max(m3, m4, m5), m5);
});

test("Round 2 · 8.2 成套实战三 & 四（10 题）数学验算", () => {
  // Set 3
  assert.equal(5250 + 44800 + 4950, 55000);
  assert.ok(Math.abs(5250 / 1.05 + 44800 / 1.12 + 4950 / 0.99 - 50000) < 1e-9);
  assert.equal(440 + 2530 + 480, 3450);
  assert.ok(Math.abs(440 / 1.1 + 2530 / 1.15 + 480 / 1.2 - 3000) < 1e-9);

  assert.equal(findQuestion("zlx-c8-s3-q1")?.answer, "B");
  const r1to10 = ((55000 - 5600 - (50000 - 5600 / 1.12)) / (50000 - 5600 / 1.12)) * 100;
  assert.equal(r1to10.toFixed(1), "9.8");

  assert.equal(findQuestion("zlx-c8-s3-q2")?.answer, "C");
  assert.equal(((44800 / 1.12 / 50000) * 100).toFixed(1), "80.0");

  assert.equal(findQuestion("zlx-c8-s3-q3")?.answer, "A");
  const marginDiff = (3450 / 55000 - 3000 / 50000) * 100;
  assert.equal(marginDiff.toFixed(2), "0.27");

  assert.equal(findQuestion("zlx-c8-s3-q4")?.answer, "D");
  const coalMom = ((12.0 * 30 - 11.2 * 31) / (11.2 * 31)) * 100;
  assert.equal(coalMom.toFixed(1), "3.7");

  assert.equal(findQuestion("zlx-c8-s3-q5")?.answer, "B");
  assert.ok(480 / 4950 > 440 / 5250 && 440 / 5250 > 2530 / 44800);

  // Set 4
  assert.equal(findQuestion("zlx-c8-s4-q1")?.answer, "A");
  assert.equal(1296 - 506 - (1080 - 440), 150);

  assert.equal(findQuestion("zlx-c8-s4-q2")?.answer, "D");
  assert.equal((((506 - 440) / 440) * 100).toFixed(1), "15.0");
  assert.equal((1080 / 440).toFixed(2), "2.45");

  assert.equal(findQuestion("zlx-c8-s4-q3")?.answer, "A");
  assert.equal(((216 / 282) * 100).toFixed(1), "76.6");
  assert.equal(((216 / 1520) * 100).toFixed(1), "14.2");

  assert.equal(findQuestion("zlx-c8-s4-q4")?.answer, "B");
  assert.equal((((1296 / 500) ** 0.2 - 1) * 100).toFixed(1), "21.0");

  assert.equal(findQuestion("zlx-c8-s4-q5")?.answer, "A");
  assert.equal(600 - 500, 100); // not strictly > 100
});

test("Round 2 · 8.3 成套实战五 & 六（10 题）数学验算", () => {
  // Set 5
  assert.equal(findQuestion("zlx-c8-s5-q1")?.answer, "C");
  assert.equal(Math.max(14.4 - 13.5, 12.0 - 9.6, 12.0 - 8.4, 4.8 - 4.5).toFixed(1), "3.6");

  assert.equal(findQuestion("zlx-c8-s5-q2")?.answer, "A");
  const tot24 = 36.0 / 0.36;
  const tot25 = 43.2 / 0.4;
  assert.equal((((tot25 - tot24) / tot24) * 100).toFixed(1), "8.0");

  assert.equal(findQuestion("zlx-c8-s5-q3")?.answer, "D");
  assert.equal((((20 - 25) / 1.25)).toFixed(1), "-4.0");

  assert.equal(findQuestion("zlx-c8-s5-q4")?.answer, "B");
  const over50Count = [
    [6.5 + 3.3, 27.0],
    [7.6 + 4.3, 29.6],
    [8.8 + 5.8, 31.7],
    [9.6 + 8.4, 36.0],
    [12.0 + 12.0, 43.2],
  ].filter(([wp, tot]) => wp! / tot! > 0.5).length;
  assert.equal(over50Count, 1);

  assert.equal(findQuestion("zlx-c8-s5-q5")?.answer, "C");
  assert.ok(tot25 - 43.2 > tot24 - 36.0);

  // Set 6
  assert.equal(findQuestion("zlx-c8-s6-q1")?.answer, "B");
  assert.equal((11200 / 1440).toFixed(2), "7.78");

  assert.equal(findQuestion("zlx-c8-s6-q2")?.answer, "C");
  assert.equal(Math.round(8250 / 1.1 + 1560 / 1.2), 8800);

  assert.equal(findQuestion("zlx-c8-s6-q3")?.answer, "D");
  assert.equal((((243 + 104 + 49) / (1440 / 1.2 - 1044 / 1.16) - 1) * 100).toFixed(1), "32.0");

  assert.equal(findQuestion("zlx-c8-s6-q4")?.answer, "A");
  assert.equal(1440 * 1.2, 1728);

  assert.equal(findQuestion("zlx-c8-s6-q5")?.answer, "C");
  assert.equal((((11200 / 1.12 - 8800) / (11200 / 1.12)) * 100).toFixed(1), "12.0");
});

test("Round 2 · 10 道新增速算热身（calc-input）数学验算", () => {
  const cases: Array<[string, number]> = [
    ["c3p1-calc-basic2", 6437 / 0.966],
    ["c3p1-calc-basic3", 2452 / 1.2258],
    ["c3p3-calc-x2", (840 * 0.167) / 1.167],
    ["c3p3-calc-x3", (570 * 0.14) / 1.14],
    ["c4p4-calc2", Math.abs((475 / 0.95 / 2500) * (-5 - 10))],
    ["c4p4-calc3", Math.abs(((220e8 / 1.1) / 400e4) * (0.1 - 0.25))],
    ["c7p1-calc-2", (8 - -10) / 0.9],
    ["c7p1-calc-3", (720 / 30) * (1.1 / 1.2)],
    ["c7p4-calc-2", ((584 / 400) ** 0.25 - 1) * 100],
    ["c7p4-calc-3", (21 - 15) / 1.15],
  ];
  for (const [id, exact] of cases) {
    const block = findCalcInput(id);
    assert.ok(block, `缺少 calc-input ${id}`);
    assert.ok(
      Math.abs(exact - block.answerValue) <= block.tolerance,
      `${id}: exact=${exact.toFixed(3)} 超出 answerValue=${block.answerValue} ± ${block.tolerance}`,
    );
  }
});
