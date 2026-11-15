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
  guardWrongTree,
  inspectReportTree,
  parseHistoryPage,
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

test("inspectReportTree: 非数组输入不抛错，按 0 节点处理", () => {
  // 接口偶尔回对象 / 字符串。契约是「拿 stats 去 guard」，不是「先 try/catch」。
  for (const bad of [{}, "x", 42, true] as const) {
    const stats = inspectReportTree(bad as never);
    assert.deepEqual(stats, { flatCount: 0, depth0Count: 0, duplicateIds: 0 });
  }
});

test("inspectReportTree.flatCount 与 flattenReportTree 的产出一致", () => {
  const tree = sixModules();
  const stats = inspectReportTree(tree);
  const flat = flattenReportTree(
    tree as unknown as Parameters<typeof flattenReportTree>[0],
  );
  assert.equal(stats.flatCount, flat.length);
});

// ---------------------------------------------------------------------------
// M36.2 错题树
// ---------------------------------------------------------------------------

test("guardWrongTree: apiCount 与唯一题数相等 → 通过", () => {
  assert.deepEqual(
    guardWrongTree({ flatCount: 849, tagCount: 3451, apiCount: 849, previousActiveCount: 849 }),
    { ok: true },
  );
});

test("guardWrongTree: apiCount=849 / flat=848 → 失败且三个数都在文案里", () => {
  const verdict = guardWrongTree({
    flatCount: 848,
    tagCount: 3451,
    apiCount: 849,
    previousActiveCount: 849,
  });
  assert.equal(verdict.ok, false);
  const reason = verdict.ok ? "" : verdict.reason;
  assert.match(reason, /不一致/);
  assert.match(reason, /apiCount=849/);
  assert.match(reason, /flatCount=848/);
  assert.match(reason, /previousActiveCount=849/);
});

test("guardWrongTree: apiCount=null 且库内 849 → 解析出 100 必须失败", () => {
  const verdict = guardWrongTree({
    flatCount: 100,
    tagCount: 400,
    apiCount: null,
    previousActiveCount: 849,
  });
  assert.equal(verdict.ok, false);
  const reason = verdict.ok ? "" : verdict.reason;
  assert.match(reason, /apiCount=null/);
  assert.match(reason, /flatCount=100/);
  assert.match(reason, /previousActiveCount=849/);
});

test("guardWrongTree: apiCount=null / flat=0 → 失败", () => {
  const verdict = guardWrongTree({
    flatCount: 0,
    tagCount: 0,
    apiCount: null,
    previousActiveCount: 0,
  });
  assert.equal(verdict.ok, false);
});

test("guardWrongTree: apiCount=null / 空库 / flat=1 → 通过（首次导入）", () => {
  assert.deepEqual(
    guardWrongTree({ flatCount: 1, tagCount: 1, apiCount: null, previousActiveCount: 0 }),
    { ok: true },
  );
});

test("guardWrongTree: apiCount=null / 库内 849 / flat=425（恰好 50%）→ 通过", () => {
  assert.deepEqual(
    guardWrongTree({ flatCount: 425, tagCount: 1700, apiCount: null, previousActiveCount: 849 }),
    { ok: true },
  );
});

test("guardWrongTree: apiCount=null / 库内 849 / flat=424 → 失败", () => {
  assert.equal(
    guardWrongTree({ flatCount: 424, tagCount: 1700, apiCount: null, previousActiveCount: 849 }).ok,
    false,
  );
});

test("guardWrongTree: tagCount=0 → 失败", () => {
  const verdict = guardWrongTree({
    flatCount: 849,
    tagCount: 0,
    apiCount: 849,
    previousActiveCount: 849,
  });
  assert.equal(verdict.ok, false);
  assert.match(verdict.ok ? "" : verdict.reason, /多标签成员/);
});

// ---------------------------------------------------------------------------
// M36.3 history cursor 三态
// ---------------------------------------------------------------------------

test("parseHistoryPage: cursor=null 是合法结束", () => {
  assert.deepEqual(parseHistoryPage({ historyItems: [], cursor: null }), {
    ok: true,
    items: [],
    nextCursor: null,
  });
});

test("parseHistoryPage: 满页 + cursor=null 是合法末页（软告警不得判失败）", () => {
  const items = Array.from({ length: 30 }, (_, i) => ({ exerciseId: i + 1 }));
  const parsed = parseHistoryPage({ historyItems: items, cursor: null });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.ok ? parsed.nextCursor : "x", null);
  assert.equal(parsed.ok ? parsed.items.length : -1, 30);
});

test("parseHistoryPage: 缺 cursor 字段 → 失败（不能当翻到底）", () => {
  const parsed = parseHistoryPage({ historyItems: [] });
  assert.equal(parsed.ok, false);
  assert.match(parsed.ok ? "" : parsed.reason, /cursor 字段缺失/);
});

test("parseHistoryPage: cursor=undefined → 失败", () => {
  const parsed = parseHistoryPage({ historyItems: [], cursor: undefined });
  assert.equal(parsed.ok, false);
  assert.match(parsed.ok ? "" : parsed.reason, /cursor 字段缺失/);
});

test("parseHistoryPage: historyItems 不是数组 → 失败", () => {
  const parsed = parseHistoryPage({ historyItems: "x", cursor: null });
  assert.equal(parsed.ok, false);
  assert.match(parsed.ok ? "" : parsed.reason, /historyItems 不是数组/);
});

test("parseHistoryPage: cursor=123 → 失败且文案带实际值", () => {
  const parsed = parseHistoryPage({ historyItems: [], cursor: 123 });
  assert.equal(parsed.ok, false);
  assert.match(parsed.ok ? "" : parsed.reason, /cursor 类型非法（实际值 123/);
});

test("parseHistoryPage: cursor=0 必须失败（falsy 不等于合法结束）", () => {
  const parsed = parseHistoryPage({ historyItems: [], cursor: 0 });
  assert.equal(parsed.ok, false);
  assert.match(parsed.ok ? "" : parsed.reason, /实际值 0/);
});

test("parseHistoryPage: cursor=\"\" → 失败且文案带空串字面量", () => {
  const parsed = parseHistoryPage({ historyItems: [], cursor: "" });
  assert.equal(parsed.ok, false);
  assert.match(parsed.ok ? "" : parsed.reason, /实际值 ""/);
});

test("parseHistoryPage: 字符串 cursor → 继续翻页", () => {
  const parsed = parseHistoryPage({
    historyItems: [{ exerciseId: 1 }],
    cursor: "3915493329_49",
  });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.ok ? parsed.nextCursor : null, "3915493329_49");
  assert.equal(parsed.ok ? parsed.items.length : -1, 1);
});

test("parseHistoryPage: null / 字符串 / 数组 page → 失败", () => {
  for (const bad of [null, "x", [], 42, undefined]) {
    const parsed = parseHistoryPage(bad);
    assert.equal(parsed.ok, false, `应失败：${JSON.stringify(bad)}`);
    assert.match(parsed.ok ? "" : parsed.reason, /history 响应不是对象/);
  }
});
