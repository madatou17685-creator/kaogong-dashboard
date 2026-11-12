import test from "node:test";
import assert from "node:assert/strict";
import {
  clampAccuracy,
  normalizeScoreDelta,
  scenarioDelta,
  scenarioScoreWith,
  scoreScenario,
} from "./projection-scenario.ts";
import type { ScenarioLine } from "./projection-scenario.ts";
import { projectionScore } from "@kg/db";

const close = (actual: number, expected: number, eps = 1e-9): void => {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${actual} != ${expected} (±${eps})`,
  );
};

/**
 * 2026-10-30 江苏A 报告树（raw）7 行：
 *   政治 15 · 常识 5 · 言语 30 · 数学 15 · 数推 5 · 判断 45 · 资料 20
 * 数学 31/78 由父行 94/45 减数推 16/14 反算。
 */
const LINES: ScenarioLine[] = [
  {
    key: "politics",
    label: "政治理论",
    questionCount: 15,
    accuracy: 26 / 51,
    source: "report",
  },
  {
    key: "common",
    label: "常识判断",
    questionCount: 5,
    accuracy: 44 / 98,
    source: "report",
  },
  {
    key: "verbal",
    label: "言语理解与表达",
    questionCount: 30,
    accuracy: 412 / 549,
    source: "report",
  },
  {
    key: "math",
    label: "数学运算（数量剩余）",
    questionCount: 15,
    accuracy: 31 / 78,
    source: "report",
  },
  {
    key: "digital",
    label: "数字推理",
    questionCount: 5,
    accuracy: 14 / 16,
    source: "report",
  },
  {
    key: "judgment",
    label: "判断推理",
    questionCount: 45,
    accuracy: 537 / 698,
    source: "report",
  },
  {
    key: "data",
    label: "资料分析",
    questionCount: 20,
    accuracy: 250 / 321,
    source: "report",
  },
];

test("scenario: 7 行合计 135 题", () => {
  assert.equal(
    LINES.reduce((sum, l) => sum + l.questionCount, 0),
    135,
  );
});

test("scenario: 初始值 = projectionScore = 68.8435735359", () => {
  const score = scoreScenario(LINES).score;
  close(score, projectionScore(LINES), 1e-12);
  close(score, 68.8435735359, 1e-9);
});

test("scenario: 数推 87.5% → 100% 差值可复算", () => {
  const delta = scenarioDelta(LINES, "digital", 1);
  close(delta, (5 * 0.125) / 135 * 100, 1e-12);
});

test("scenario: 数学 39.7436% → 55% 差值 = 1.6952", () => {
  const delta = scenarioDelta(LINES, "math", 0.55);
  close(delta, 1.6951566952, 1e-9);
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

test("scenario: 浮点尾差归零，初始显示 0.00", () => {
  assert.equal(normalizeScoreDelta(-0.004), 0);
  assert.equal(normalizeScoreDelta(0.004), 0);
  assert.equal(normalizeScoreDelta(-0.0000001), 0);
});

test("scenario: 真实变化保留正负", () => {
  assert.ok(normalizeScoreDelta(-0.006) < 0);
  assert.ok(normalizeScoreDelta(0.006) > 0);
  assert.equal(normalizeScoreDelta(Number.NaN), 0);
});
