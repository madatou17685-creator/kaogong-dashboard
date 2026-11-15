/**
 * payload-guards 单测（M36）
 *
 * 这些用例就是四道闸门的「行为契约」：任何一条改动都应当先在这里失败，
 * 而不是等到某天残缺响应把库写坏。
 */
import test from "node:test";
import assert from "node:assert/strict";
import { flattenReportTree } from "@kg/db";
import {
  guardReportTree,
  inspectReportTree,
} from "./payload-guards.ts";

// ---------------------------------------------------------------------------
// fixture：江苏A 口径的迷你报告树（6 个一级模块，每个 1 个子节点 = 12 节点）
// ---------------------------------------------------------------------------

function node(id: number, name: string, children: unknown[] = []): Record<string, unknown> {
  return { id, name, answerCount: 0, questionCount: 0, keypoints: children };
}

function sixModules(): Record<string, unknown>[] {
  return [
    node(1, "政治理论", [node(11, "新思想")]),
    node(2, "常识判断", [node(21, "政治常识")]),
    node(3, "言语理解与表达", [node(31, "逻辑填空")]),
    node(4, "数量关系", [node(41, "数字推理")]),
    node(5, "判断推理", [node(51, "图形推理")]),
    node(6, "资料分析", [node(61, "文字资料")]),
  ];
}

// ---------------------------------------------------------------------------
// M36.1 报告树
// ---------------------------------------------------------------------------

test("inspectReportTree: 空数组 → flat=0 / depth0=0", () => {
  const stats = inspectReportTree([]);
  assert.deepEqual(stats, { flatCount: 0, depth0Count: 0, duplicateIds: 0 });
});

test("guardReportTree: 空输入必须失败（不得清库）", () => {
  const verdict = guardReportTree(inspectReportTree([]), 200);
  assert.equal(verdict.ok, false);
  assert.match(verdict.ok ? "" : verdict.reason, /没有可解析节点/);
});

test("guardReportTree: [null] → 失败", () => {
  const stats = inspectReportTree([null]);
  assert.equal(stats.flatCount, 0);
  const verdict = guardReportTree(stats, 200);
  assert.equal(verdict.ok, false);
});

test("guardReportTree: [null]×6 → depth0=0（槽位不计）→ 失败", () => {
  const stats = inspectReportTree([null, null, null, null, null, null]);
  assert.deepEqual(stats, { flatCount: 0, depth0Count: 0, duplicateIds: 0 });
  assert.equal(guardReportTree(stats, 200).ok, false);
});

test("guardReportTree: 6 个一级节点但只有 2 个有效 → depth0=2 → 失败", () => {
  const stats = inspectReportTree([node(1, "政治理论"), node(2, "常识判断"), null, null, null, null]);
  assert.equal(stats.depth0Count, 2);
  assert.equal(stats.flatCount, 2);
  const verdict = guardReportTree(stats, 200);
  assert.equal(verdict.ok, false);
  assert.match(verdict.ok ? "" : verdict.reason, /一级节点只有 2 个/);
});

test("guardReportTree: [{}] → 无可解析节点 → 失败", () => {
  const stats = inspectReportTree([{}]);
  assert.equal(stats.flatCount, 0);
  assert.equal(stats.depth0Count, 1);
  assert.equal(guardReportTree(stats, 0).ok, false);
});

test("guardReportTree: 合法 6 模块 → 通过", () => {
  const tree = sixModules();
  const stats = inspectReportTree(tree);
  assert.deepEqual(stats, { flatCount: 12, depth0Count: 6, duplicateIds: 0 });
  assert.deepEqual(guardReportTree(stats, 12), { ok: true });
});

test("guardReportTree: 节点数腰斩（40 → 12，<50%）→ 失败", () => {
  const stats = inspectReportTree(sixModules());
  const verdict = guardReportTree(stats, 40);
  assert.equal(verdict.ok, false);
  assert.match(verdict.ok ? "" : verdict.reason, /从 40 降到 12/);
});

test("guardReportTree: keypointId 重复 → 失败", () => {
  const tree = [
    node(1, "政治理论"),
    node(2, "常识判断"),
    node(3, "言语理解与表达"),
    node(4, "数量关系"),
    node(5, "判断推理"),
    node(5, "判断推理（重复）"),
  ];
  const stats = inspectReportTree(tree);
  assert.equal(stats.depth0Count, 6);
  assert.equal(stats.duplicateIds, 1);
  const verdict = guardReportTree(stats, 6);
  assert.equal(verdict.ok, false);
  assert.match(verdict.ok ? "" : verdict.reason, /重复 1 个/);
});

test("guardReportTree: 空库首灌（previousCatalogCount=0）跳过收缩规则", () => {
  const stats = inspectReportTree(sixModules());
  assert.deepEqual(guardReportTree(stats, 0), { ok: true });
});

test("guardReportTree: allowShrink 只放开收缩规则", () => {
  const stats = inspectReportTree(sixModules());
  assert.deepEqual(guardReportTree(stats, 40, { allowShrink: true }), { ok: true });

  // 其余四条不可绕过：depth0 不足时 allowShrink 也不放行
  const broken = inspectReportTree([node(1, "政治理论")]);
  assert.equal(guardReportTree(broken, 40, { allowShrink: true }).ok, false);
});

test("guardReportTree: 6 个一级节点但子节点全为 null → 收缩规则拦住", () => {
  // 验收要点里的第 3 种形状：一级模块还在，但每个模块的子节点全是 null。
  // 单看 depth0 会通过，靠「节点数腰斩」拦住（371 → 6）。
  const tree = sixModules().map((m) => ({ ...m, keypoints: [null, null] }));
  const stats = inspectReportTree(tree);
  assert.deepEqual(stats, { flatCount: 6, depth0Count: 6, duplicateIds: 0 });
  const verdict = guardReportTree(stats, 371);
  assert.equal(verdict.ok, false);
  assert.match(verdict.ok ? "" : verdict.reason, /从 371 降到 6/);
});

test("inspectReportTree.flatCount 与 flattenReportTree 的产出一致", () => {
  const tree = sixModules();
  const stats = inspectReportTree(tree);
  const flat = flattenReportTree(
    tree as unknown as Parameters<typeof flattenReportTree>[0],
  );
  assert.equal(stats.flatCount, flat.length);
});
