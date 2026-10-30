import test from "node:test";
import assert from "node:assert/strict";
import {
  projectionScore,
  residualAccuracy,
} from "./projection.ts";

const close = (actual: number, expected: number, eps = 1e-3): void => {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${actual} != ${expected} (±${eps})`,
  );
};

/**
 * 2026-10-30 江苏A 报告树（raw）：
 *   政治 26/51 · 常识 44/98 · 言语 412/549 · 数学 31/78 ·
 *   数推 14/16 · 判断 537/698 · 资料 250/321
 * 数学 31/78 由父行减数字推理反算（94×47.87% − 16×87.5%）。
 */
const JIANGSU_A = [
  { questionCount: 15, accuracy: 26 / 51 },
  { questionCount: 5, accuracy: 44 / 98 },
  { questionCount: 30, accuracy: 412 / 549 },
  { questionCount: 15, accuracy: 31 / 78 },
  { questionCount: 5, accuracy: 14 / 16 },
  { questionCount: 45, accuracy: 537 / 698 },
  { questionCount: 20, accuracy: 250 / 321 },
] as const;

test("projectionScore: 江苏A 7 行 → 68.8436", () => {
  close(projectionScore(JIANGSU_A), 68.8435735359);
});

test("projectionScore: 合计题量 135", () => {
  assert.equal(
    JIANGSU_A.reduce((sum, p) => sum + p.questionCount, 0),
    135,
  );
});

test("residualAccuracy: 数量 94/45 减数推 16/14 → 31/78", () => {
  const acc = residualAccuracy(45, 94, 14, 16, 45 / 94);
  close(acc, 31 / 78, 1e-12);
});

test("residualAccuracy: 分母 <=0 回退父行正确率", () => {
  close(residualAccuracy(45, 94, 96, 100, 45 / 94), 45 / 94, 1e-12);
  close(residualAccuracy(0, 0, 0, 0, 0.5), 0.5, 1e-12);
});

test("residualAccuracy: 子行正确数超过父行时不为负", () => {
  assert.equal(residualAccuracy(1, 10, 5, 8, 0.1), 0);
});

test("projectionScore: 空数组返回 0，正常权重可复算", () => {
  assert.equal(projectionScore([]), 0);
  close(
    projectionScore([
      { questionCount: 8, accuracy: 0.5 },
      { questionCount: 2, accuracy: 1 },
    ]),
    60,
  );
});
