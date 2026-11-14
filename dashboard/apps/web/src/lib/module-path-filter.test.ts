import test from "node:test";
import assert from "node:assert/strict";
import {
  filterKeypointRowsByPath,
  isWithinKeypointPath,
} from "./module-path-filter.ts";

const ROWS = [
  { keypointId: 1, path: "判断推理 > 图形推理 > 平移" },
  { keypointId: 2, path: "判断推理 > 图形推理 > 旋转" },
  { keypointId: 3, path: "判断推理 > 定义判断" },
  { keypointId: 4, path: "言语理解与表达 > 逻辑填空" },
];

test("path 为空：不过滤，mode=none", () => {
  for (const raw of [undefined, null, "", "   "]) {
    const result = filterKeypointRowsByPath(ROWS, raw);
    assert.equal(result.mode, "none");
    assert.equal(result.path, null);
    assert.equal(result.rows.length, ROWS.length);
  }
});

test("精确匹配优先于前缀", () => {
  const result = filterKeypointRowsByPath(
    ROWS,
    "判断推理 > 图形推理 > 平移",
  );
  assert.equal(result.mode, "exact");
  assert.deepEqual(result.rows.map((row) => row.keypointId), [1]);
});

test("无精确叶子时按前缀匹配", () => {
  const result = filterKeypointRowsByPath(ROWS, "判断推理 > 图形推理");
  assert.equal(result.mode, "prefix");
  assert.deepEqual(result.rows.map((row) => row.keypointId), [1, 2]);
});

test("无匹配回退全部，mode=fallback", () => {
  const result = filterKeypointRowsByPath(ROWS, "判断推理 > 图形推理 > 不存在");
  assert.equal(result.mode, "fallback");
  assert.equal(result.rows.length, ROWS.length);
  assert.equal(result.path, "判断推理 > 图形推理 > 不存在");
});

test("百分号编码兼容；非法编码不抛错", () => {
  const encoded = encodeURIComponent("判断推理 > 图形推理");
  const result = filterKeypointRowsByPath(ROWS, encoded);
  assert.equal(result.mode, "prefix");
  assert.equal(result.rows.length, 2);

  const invalid = filterKeypointRowsByPath(ROWS, "%E0%A4%A");
  assert.equal(invalid.mode, "fallback");
});

test("isWithinKeypointPath：等于或 ` > ` 前缀，避免同名前缀误命中", () => {
  assert.equal(isWithinKeypointPath("A > B", "A"), true);
  assert.equal(isWithinKeypointPath("A", "A"), true);
  assert.equal(isWithinKeypointPath("AB > C", "A"), false);
  assert.equal(isWithinKeypointPath("A > BC", "A > B"), false);
});
