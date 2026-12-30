import assert from "node:assert/strict";
import test from "node:test";
import {
  buildRSquaredTrick,
  buildSplitMulSteps,
  computeAssumeAssignPlan,
  defaultFirstA,
  matchFractionAnchor,
  round1,
} from "./ziliaofenxi-div-convert-math.ts";

test("buildSplitMulSteps: 5.9904% 归整为直乘 6%，不再被 5% 锚点劫持成 5%+0.99%", () => {
  const pos64 = buildSplitMulSteps(6250, 6.4 - (6.4 * 6.4) / 100);
  assert.equal(pos64.expr, "6250 × 6%");
  assert.equal(pos64.calcLine, "375");
  assert.equal(pos64.result, 375);

  // 真正的 .25 保留两位小数（如 -5% → r'=5.25%）
  const intro = buildSplitMulSteps(1000, 5.25);
  assert.equal(intro.expr, "1000 × (5% + 0.25%)");
  assert.equal(intro.result, 52.5);

  // -5.2% → r'=5.47% → 5% + 0.5%
  const neg52 = buildSplitMulSteps(4280, 5.2 + (5.2 * 5.2) / 100);
  assert.equal(neg52.expr, "4280 × (5% + 0.5%)");
  assert.equal(neg52.result, 235.4);

  // 4.0% 与 6.0% 整数直接单步乘，不拆成 5%±1%
  assert.equal(buildSplitMulSteps(5000, 4.0).expr, "5000 × 4%");
  assert.equal(buildSplitMulSteps(5000, 6.0).expr, "5000 × 6%");
});

test("matchFractionAnchor: |R| > 10% 超界红灯区强制关闭百化分联动", () => {
  // 合法区 -7.7% → r' = 8.29% 命中 1/12
  const hit = matchFractionAnchor(7.7 + (7.7 * 7.7) / 100, 7.7);
  assert.equal(hit?.label, "1/12");

  // 超 10% 红灯区即使 r' 凑巧贴近 1/6、1/7、1/10 也必须返回 null
  assert.equal(matchFractionAnchor(16.67, 14.5), null);
  assert.equal(matchFractionAnchor(14.31, 12.7), null);
  assert.equal(matchFractionAnchor(10.02, 11.3), null);
});

test("buildRSquaredTrick: |r| < 1% 边界不输出 1×0.0=0 荒诞口诀", () => {
  const small = buildRSquaredTrick(0.5);
  assert.ok(small.trickText.includes("直接忽略"));
  assert.ok(!small.trickText.includes("× 0.0"));

  const normal = buildRSquaredTrick(5.2);
  assert.ok(normal.trickText.includes("5 × 5.4 = 27"));
});

test("defaultFirstA: 仅在小数部分 ≥ 0.75 向上凑整，不误翻 25%/33%/50% 正余数预设", () => {
  assert.equal(defaultFirstA(588, 12.8), 500);
  assert.equal(defaultFirstA(634, 9.2), 600); // 580.6/100 = 5.806 -> 向上凑 600
  assert.equal(defaultFirstA(958, 25.4), 700); // 764/100 = 7.64 < 7.75 -> 保留 700 正余数
  assert.equal(defaultFirstA(740, 33.5), 500); // 554.3/100 = 5.54 -> 保留 500 正余数
  assert.equal(defaultFirstA(820, 51), 500); // 543/100 = 5.43 -> 保留 500 正余数
  assert.equal(defaultFirstA(4260, -18.5), 5000); // 5227/500 = 10.45 -> 保留 5000
});

test("computeAssumeAssignPlan: 全部 7 个预设按 6 档口算真实估算且恒满足 A + X = B", () => {
  const presets = [
    { b: 588, rPct: 12.8, a1: 500, expectA: 521, expectX: 67, expectMid: false },
    { b: 1350, rPct: 19, a1: 1000, expectA: 1135, expectX: 215, expectMid: true },
    { b: 634, rPct: 9.2, a1: 600, expectNegRem: true, expectMid: false },
    { b: 958, rPct: 25.4, a1: 700, expectNegRem: false, expectMid: false },
    { b: 740, rPct: 33.5, a1: 500, expectNegRem: false, expectMid: false },
    { b: 820, rPct: 51, a1: 500, expectNegRem: false, expectMid: false },
    { b: 4260, rPct: -18.5, a1: 5000, expectMid: true },
  ];

  for (const p of presets) {
    const plan = computeAssumeAssignPlan(p.b, p.rPct, p.a1);
    assert.equal(round1(plan.totalA + plan.totalX), round1(p.b), `B=${p.b} 必须恒满足 A+X=B`);
    assert.equal(plan.hasMidLayer, p.expectMid, `B=${p.b} hasMidLayer`);
    if (p.expectA !== undefined) assert.equal(plan.totalA, p.expectA);
    if (p.expectX !== undefined) assert.equal(plan.totalX, p.expectX);
    if (p.expectNegRem === true) assert.ok(plan.rem1 < 0, `B=${p.b} 应产生负余数`);
    if (p.expectNegRem === false) assert.ok(plan.rem1 > 0, `B=${p.b} 应保持正余数`);
    // 口算误差应严格控制在合理范围内（相对基期 ≤ 0.5%）
    const baseErrPct = (Math.abs(plan.totalA - plan.exactA) / Math.abs(plan.exactA)) * 100;
    assert.ok(baseErrPct <= 0.5, `B=${p.b} 基期误差 ${baseErrPct.toFixed(3)}% 过大`);
  }

  // 大幅拖滑杆超抓/欠抓边界检验
  for (const [b, rPct, a1] of [
    [1350, 19, 1550],
    [1350, 19, 600],
    [4260, -18.5, 6000],
    [820, 85, 400],
  ] as const) {
    const plan = computeAssumeAssignPlan(b, rPct, a1);
    assert.equal(round1(plan.totalA + plan.totalX), round1(b));
    const baseErrPct = (Math.abs(plan.totalA - plan.exactA) / Math.abs(plan.exactA)) * 100;
    assert.ok(baseErrPct <= 1.0, `边界 (${b},${rPct},${a1}) 误差 ${baseErrPct.toFixed(2)}% 过大`);
  }
});
