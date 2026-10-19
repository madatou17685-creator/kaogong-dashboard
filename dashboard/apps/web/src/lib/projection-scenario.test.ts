import test from "node:test";
import assert from "node:assert/strict";
import {
  clampAccuracy,
  scenarioDelta,
  scenarioScoreWith,
  scoreScenario,
} from "./projection-scenario.ts";
import type { ScenarioLine } from "./projection-scenario.ts";
import { projectionA, projectionB } from "@kg/db";
import type { ModuleAccuracyInput } from "@kg/db";

const close = (actual: number, expected: number, eps = 1e-9): void => {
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

const LINES: ScenarioLine[] = [
  {
    key: "politics",
    label: "政治理论",
    questionCount: 8,
    accuracy: ACC.politics,
    source: "report",
  },
  {
    key: "common",
    label: "常识判断",
    questionCount: 7,
    accuracy: ACC.common,
    source: "report",
  },
  {
    key: "verbal",
    label: "言语理解与表达",
    questionCount: 15,
    accuracy: ACC.verbal,
    source: "report",
  },
  {
    key: "math",
    label: "数学运算",
    questionCount: 10,
    accuracy: ACC.quantity,
    source: "report",
  },
  {
    key: "digital",
    label: "数字推理",
    questionCount: 5,
    accuracy: 0,
    source: "zero",
  },
  {
    key: "judgment",
    label: "判断推理（除科推）",
    questionCount: 20,
    accuracy: ACC.judgment,
    source: "report",
  },
  {
    key: "science",
    label: "科学推理",
    questionCount: 5,
    accuracy: 0,
    source: "zero",
  },
  {
    key: "data",
    label: "资料分析",
    questionCount: 20,
    accuracy: ACC.data,
    source: "report",
  },
];

test("scenario: 8 行合计 90 题", () => {
  assert.equal(
    LINES.reduce((sum, l) => sum + l.questionCount, 0),
    90,
  );
});

test("scenario: 初始值 = projectionA = 60.29879826705344", () => {
  const score = scoreScenario(LINES).score;
  close(score, projectionA(ACC), 1e-12);
  close(score, 60.29879826705344, 1e-12);
});

test("scenario: 数推 28% = projectionB = 61.854353822609", () => {
  const score = scenarioScoreWith(LINES, "digital", 0.28);
  close(score, projectionB(ACC), 1e-12);
  close(score, 61.854353822609, 1e-12);
});

test("scenario: 数学 40.54% → 55% 差值 = 1.6066", () => {
  const delta = scenarioDelta(LINES, "math", 0.55);
  close(delta, 1.6066066066066, 1e-12);
});

test("scenario: 越界值被夹到 0-1", () => {
  assert.equal(clampAccuracy(-0.2), 0);
  assert.equal(clampAccuracy(1.2), 1);
  assert.equal(clampAccuracy(Number.NaN), 0);
  close(scenarioScoreWith(LINES, "math", 2), scoreScenario(
    LINES.map((l) => (l.key === "math" ? { ...l, accuracy: 1 } : l)),
  ).score);
});

test("scenario: 空数组返回 0，不产生 NaN", () => {
  const result = scoreScenario([]);
  assert.equal(result.score, 0);
  assert.equal(result.totalQuestions, 0);
});
