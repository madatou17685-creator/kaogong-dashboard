import test from "node:test";
import assert from "node:assert/strict";
import {
  projectionA,
  projectionB,
  projectionScience,
  projectionScore,
} from "./projection.ts";
import type { ModuleAccuracyInput } from "./projection.ts";

const close = (actual: number, expected: number, eps = 1e-3): void => {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${actual} != ${expected} (±${eps})`,
  );
};

/** 2026-10-19 报告六模块原始正确率（0-1） */
const ACC: ModuleAccuracyInput = {
  politics: 0.5098039215686274,
  common: 0.4778761061946903,
  verbal: 0.75,
  quantity: 0.40540540540540543,
  judgment: 0.7696879643387815,
  data: 0.8073770491803279,
};

test("projectionA: 数推/科推均 0 → 60.2988", () => {
  close(projectionA(ACC), 60.2988);
});

test("projectionB: 数推 28% → 61.8544", () => {
  close(projectionB(ACC), 61.8544);
});

test("projection: B − A = 1.5556", () => {
  close(projectionB(ACC) - projectionA(ACC), 1.5556);
});

test("projection: 科推 60% 情景 +3.3333", () => {
  close(projectionScience(ACC, 0.28, 0.6) - projectionB(ACC), 3.3333);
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
