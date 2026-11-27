import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  KEYPOINT_SEARCH_MAX_LEN,
  filterKeypointRows,
  hasActiveKeypointFilters,
  parseKeypointFilterParams,
} from "./keypoints.ts";
import type { KeypointPriorityRow } from "./priority.ts";

function makeRow(
  overrides: Partial<KeypointPriorityRow> & Pick<KeypointPriorityRow, "keypointId" | "name" | "module">,
): KeypointPriorityRow {
  const n = overrides.n ?? 20;
  return {
    rank: 1,
    path: `${overrides.module} > ${overrides.name}`,
    n,
    correct: 10,
    q: 100,
    rawAccuracy: 0.5,
    shrunkAccuracy: 0.55,
    target: 0.8,
    gap: 0.25,
    coverage: 0.2,
    unanswered: 80,
    share: 0.1,
    moduleQ: 1000,
    blueprintQ: 20,
    blueprintFullQ: 20,
    roi: 0.05,
    priorFrom: overrides.module,
    priorN: 100,
    lowSample: n < 10,
    ...overrides,
  };
}

describe("parseKeypointFilterParams", () => {
  it("空参数时返回默认值且 fallback=false", () => {
    assert.deepEqual(parseKeypointFilterParams({}), {
      module: null,
      sample: "all",
      gap: "all",
      q: "",
      fallback: false,
    });
  });

  it("接受合法参数并对关键词做 trim 与长度截断", () => {
    const longQ = `  ${"增长率".repeat(40)}  `;
    const parsed = parseKeypointFilterParams({
      module: "资料分析",
      sample: "sufficient",
      gap: "has_gap",
      q: longQ,
    });
    assert.equal(parsed.module, "资料分析");
    assert.equal(parsed.sample, "sufficient");
    assert.equal(parsed.gap, "has_gap");
    assert.equal(parsed.q.length, KEYPOINT_SEARCH_MAX_LEN);
    assert.equal(parsed.fallback, false);
  });

  it("非法参数静默回退默认并标记 fallback=true", () => {
    const parsed = parseKeypointFilterParams({
      module: "不存在模块",
      sample: "invalid",
      gap: "unknown",
    });
    assert.deepEqual(parsed, {
      module: null,
      sample: "all",
      gap: "all",
      q: "",
      fallback: true,
    });
  });

  it("module=all 视作全部模块且不触发 fallback", () => {
    const parsed = parseKeypointFilterParams({ module: "all" });
    assert.equal(parsed.module, null);
    assert.equal(parsed.fallback, false);
  });
});

describe("filterKeypointRows & hasActiveKeypointFilters", () => {
  const rows: KeypointPriorityRow[] = [
    makeRow({
      keypointId: 1,
      name: "综合分析",
      module: "资料分析",
      path: "资料分析 > 综合分析",
      n: 44,
      gap: 0.206,
      lowSample: false,
    }),
    makeRow({
      keypointId: 2,
      name: "简单计算",
      module: "资料分析",
      path: "资料分析 > 简单计算",
      n: 30,
      gap: 0,
      lowSample: false,
    }),
    makeRow({
      keypointId: 3,
      name: "多级数列",
      module: "数量关系",
      path: "数量关系 > 数字推理 > 多级数列",
      n: 1,
      gap: 0.311,
      lowSample: true,
    }),
    makeRow({
      keypointId: 4,
      name: "对应关系-前后呼应",
      module: "言语理解与表达",
      path: "言语理解与表达 > 逻辑填空 > 语境分析 > 对应关系-前后呼应",
      n: 212,
      gap: 0.1,
      lowSample: false,
    }),
  ];

  it("无筛选时返回全部行且 hasActiveKeypointFilters=false", () => {
    const filters = parseKeypointFilterParams({});
    assert.equal(hasActiveKeypointFilters(filters), false);
    assert.equal(filterKeypointRows(rows, filters).length, 4);
  });

  it("按模块/样本量/缺口单独筛选", () => {
    assert.deepEqual(
      filterKeypointRows(rows, parseKeypointFilterParams({ module: "资料分析" })).map((r) => r.keypointId),
      [1, 2],
    );
    assert.deepEqual(
      filterKeypointRows(rows, parseKeypointFilterParams({ sample: "low" })).map((r) => r.keypointId),
      [3],
    );
    assert.deepEqual(
      filterKeypointRows(rows, parseKeypointFilterParams({ sample: "sufficient" })).map((r) => r.keypointId),
      [1, 2, 4],
    );
    assert.deepEqual(
      filterKeypointRows(rows, parseKeypointFilterParams({ gap: "met" })).map((r) => r.keypointId),
      [2],
    );
    assert.deepEqual(
      filterKeypointRows(rows, parseKeypointFilterParams({ gap: "has_gap" })).map((r) => r.keypointId),
      [1, 3, 4],
    );
  });

  it("按关键词匹配考点名或完整路径（大小写不敏感）与多条件组合", () => {
    assert.deepEqual(
      filterKeypointRows(rows, parseKeypointFilterParams({ q: "语境分析" })).map((r) => r.keypointId),
      [4],
    );
    assert.deepEqual(
      filterKeypointRows(
        rows,
        parseKeypointFilterParams({ module: "资料分析", sample: "sufficient", gap: "has_gap", q: "综合" }),
      ).map((r) => r.keypointId),
      [1],
    );
  });
});
