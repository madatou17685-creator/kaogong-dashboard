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

test("2.3 重构新增母题与近选项截位直除盲测题数学验算", () => {
  const we1 = findQuestion("zlx-c2-p3-we-q1");
  assert.equal(we1?.answer, "C");
  assert.equal(((219 / 764) * 100).toFixed(1), "28.7");

  const we3 = findQuestion("zlx-c2-p3-we-q3");
  assert.equal(we3?.answer, "B");
  assert.equal((76380 / 2456).toFixed(1), "31.1");

  const q4 = findQuestion("zlx-c2-p3-q4");
  assert.equal(q4?.answer, "B");
  assert.equal((84625 / 2318).toFixed(1), "36.5");

  const q5 = findQuestion("zlx-c2-p3-q5");
  assert.equal(q5?.answer, "B");
  assert.equal((43850 / 19360).toFixed(2), "2.26");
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

test("Round 2 · 8.2 成套实战三 & 四（2024 年国考 2 套 10 题）数学验算", () => {
  // Set 3: 2024 年国考 S 省 12315 诉求
  assert.equal(findQuestion("zlx-c8-s3-q1")?.answer, "D");
  const rReport = 8.9 / (26.3 - 8.9);
  const rComplaint = 14.0 / (55.6 - 14.0);
  const rConsult = 16.0 / (138.5 - 16.0);
  assert.ok(rReport > rComplaint && rComplaint > rConsult);

  assert.equal(findQuestion("zlx-c8-s3-q2")?.answer, "A");
  const hotlineDiff = (304498 / 556063 - 61021 / 263129) * 100;
  assert.ok(hotlineDiff > 30);

  assert.equal(findQuestion("zlx-c8-s3-q3")?.answer, "A");
  const m = [15.2, 12.8, 20.1, 16.6, 18.5, 21.2, 21.6, 22.0, 20.0, 17.7, 17.8, 17.0];
  const d2to5 = [m[1]! - m[0]!, m[2]! - m[1]!, m[3]! - m[2]!, m[4]! - m[3]!];
  assert.ok(d2to5[0]! < 0 && d2to5[1]! > 7 && d2to5[2]! < d2to5[0]! && d2to5[3]! > 0);

  assert.equal(findQuestion("zlx-c8-s3-q4")?.answer, "A");
  const q1 = 15.2 + 12.8 + 20.1;
  const q2 = 16.6 + 18.5 + 21.2;
  const q3 = 21.6 + 22.0 + 20.0;
  const q4 = 17.7 + 17.8 + 17.0;
  assert.equal(Math.min(q1, q2, q3, q4), q1);

  assert.equal(findQuestion("zlx-c8-s3-q5")?.answer, "C");
  assert.ok(121266 / (62890 + 121266) > 2291 / (2078 + 2291));
  const netSum =
    62890 + 92029 + 78696 + 7189 + 7280 + 121266 + 35292 + 38045 + 2518 + 2304;
  assert.ok(netSum > 400000);

  // Set 4: 2024 年国考电化学储能电站
  assert.equal(findQuestion("zlx-c8-s4-q1")?.answer, "C");
  const small2021 = 472 - 26 - 275 - (194 - 19 - 114);
  const total2021 = 472 - 194;
  assert.equal(((small2021 / total2021) * 100).toFixed(1), "39.6");

  assert.equal(findQuestion("zlx-c8-s4-q2")?.answer, "D");
  const avgRatio = (4.64 / 19) / (2.92 / 114);
  assert.ok(Math.abs(avgRatio - 9.534) < 0.01);

  assert.equal(findQuestion("zlx-c8-s4-q3")?.answer, "B");
  assert.equal(((7.86 / (14.05 - 7.86)) * 100).toFixed(1), "127.0");

  assert.equal(findQuestion("zlx-c8-s4-q4")?.answer, "B");
  assert.ok(5.6 > 3.7 && 86.5 < 88.7 && 0 < 0.3 && 2.7 < 4.0);

  assert.equal(findQuestion("zlx-c8-s4-q5")?.answer, "A");
  assert.ok(5.99 / 26 > (5.99 - 4.64) / (26 - 19));
  assert.ok(14.05 - 5.99 - 7.23 < 1);
  assert.ok(100 - 86.5 - 2.7 - 5.6 > 5);
});

test("Round 2 · 8.3 成套实战五 & 六（2024 年国考/联考 2 套 10 题）数学验算", () => {
  // Set 5: 2024 年国考中型灌区
  assert.equal(findQuestion("zlx-c8-s5-q1")?.answer, "A");
  const midIrr = 27.6 + 15.0 + 11.5 + 26.2 + 27.0 + 6.3;
  const neIrr = 1.8 + 9.4 + 13.4;
  assert.ok(midIrr / neIrr > 4.5 && midIrr / neIrr < 5);

  assert.equal(findQuestion("zlx-c8-s5-q2")?.answer, "C");
  const midWater = 6499.5 + 6997.1 + 3291.5 + 10254.1 + 10055.2 + 1020.6;
  const waterShare = (midWater / 121283.6) * 100;
  assert.ok(waterShare > 30 && waterShare < 40);

  assert.equal(findQuestion("zlx-c8-s5-q3")?.answer, "C");
  assert.ok(53.2 / 11.5 > 25.2 / 6.3 && 53.2 / 11.5 > 40.5 / 15.0 && 53.2 / 11.5 > 70.1 / 26.2);

  assert.equal(findQuestion("zlx-c8-s5-q4")?.answer, "D");
  const midGrain = 5422.5 + 7469.1 + 4320.2 + 5039.3 + 10885.0 + 3785.6;
  assert.ok((midGrain / 368000) * 100 > 10);

  assert.equal(findQuestion("zlx-c8-s5-q5")?.answer, "B");
  const neOver10 = [
    [neIrr, 264.8],
    [11.1 + 25.6 + 73.4, 1168.4],
    [340.5 + 3690.2 + 8443.6, 121918.9],
    [1662.2 + 2601.9 + 8999.3, 121283.6],
  ].filter(([ne, tot]) => ne! / tot! > 0.1).length;
  assert.equal(neOver10, 2);

  // Set 6: 2024 年联考数字经济核心产业
  assert.equal(findQuestion("zlx-c8-s6-q1")?.answer, "A");
  const sw2022 = 12.33 / 1.134;
  assert.ok(sw2022 > 10.7 && sw2022 < 10.9);

  assert.equal(findQuestion("zlx-c8-s6-q2")?.answer, "D");
  const inet = [21.4, 12.5, 21.2, -1.1, 6.8];
  const elec = [9.3, 7.7, 15.7, 7.6, 3.4];
  assert.equal(inet.filter((v, i) => v > elec[i]!).length, 4);

  assert.equal(findQuestion("zlx-c8-s6-q3")?.answer, "B");
  const inet2025 = 1.75 * 1.068 * 1.068;
  assert.ok(inet2025 > 1.8 && inet2025 < 2.0);

  assert.equal(findQuestion("zlx-c8-s6-q4")?.answer, "B");
  assert.ok(inet[3]! < 0);

  assert.equal(findQuestion("zlx-c8-s6-q5")?.answer, "D");
  assert.ok(1.223 * 1.188 * 1.093 - 1 > 0.5);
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

test("2.4 除法转换重构：6 道盲选招估算无剧透与容差门禁 + 3 道新增选择题数学验算", () => {
  // 1. 6 道混排盲选招估算：精确值吻合、朴素 B×R / 一阶近似必判错、题干不泄招、hint 不泄最终数值
  const c2p4Calcs: Array<{ id: string; exact: number; trapValue: number }> = [
    { id: "c2-p4-calc1", exact: (3528 * 0.053) / 0.947, trapValue: 3528 * 0.053 },
    { id: "c2-p4-calc2", exact: (725 * 0.181) / 1.181, trapValue: 725 * 0.181 },
    { id: "c2-p4-calc3", exact: (6720 * 0.144) / 0.856, trapValue: 6720 * 0.144 },
    { id: "c2-p4-calc4", exact: 942 / 1.225, trapValue: 942 * (1 - 0.225) },
    { id: "c2-p4-calc5", exact: 5753 / 1.076, trapValue: 5753 * (1 - 0.076) },
    { id: "c2-p4-calc6", exact: 3240 / 1.167, trapValue: 3240 * (1 - 0.167) },
  ];
  for (const item of c2p4Calcs) {
    const block = findCalcInput(item.id);
    assert.ok(block, `缺少 ${item.id}`);
    assert.ok(
      Math.abs(item.exact - block.answerValue) <= 0.1,
      `${item.id}: answerValue=${block.answerValue} 与精确值 ${item.exact.toFixed(3)} 偏差过大`,
    );
    assert.ok(
      Math.abs(item.trapValue - block.answerValue) > block.tolerance,
      `${item.id}: 典型错误值 ${item.trapValue.toFixed(2)} 竟落入容差 ±${block.tolerance}`,
    );
    const promptStr = typeof block.prompt === "string" ? block.prompt : "";
    assert.ok(
      !/用化除为乘|用假设分配|用\s*415/u.test(promptStr),
      `${item.id}: 题干泄密招式名`,
    );
    const hintStr = typeof block.hint === "string" ? block.hint : "";
    const hintNums = (hintStr.match(/\d+(?:\.\d+)?/gu) ?? []).map(Number);
    for (const n of hintNums) {
      assert.ok(
        Math.abs(n - block.answerValue) > block.tolerance,
        `${item.id}: 算前 hint 出现落入容差区的剧透数值 ${n}`,
      );
    }
  }

  // 2. 新增 3 道 4 选精编题数学验算
  const q9f = findQuestion("zlx-c2-q9f");
  assert.equal(q9f?.answer, "B");
  assert.equal(q9f?.isRealQuestion, false);
  assert.equal(((5310 * 0.284) / 1.284).toFixed(1), "1174.5");

  const q9d = findQuestion("zlx-c2-q9d");
  assert.equal(q9d?.answer, "D");
  assert.equal(q9d?.isRealQuestion, false);
  assert.equal(((6580 * 0.126) / 0.874).toFixed(1), "948.6");

  const q9e = findQuestion("zlx-c2-q9e");
  assert.equal(q9e?.answer, "A");
  assert.equal(q9e?.isRealQuestion, false);
  assert.equal((54820 / 1.186 - 7630 / 1.074).toFixed(1), "39118.3");
});
