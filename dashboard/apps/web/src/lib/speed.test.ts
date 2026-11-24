import test from "node:test";
import assert from "node:assert/strict";
import { getExamPreset } from "@kg/db";
import { moduleSpeedQuadrant } from "./speed.ts";

test("moduleSpeedQuadrant: 资料分析 75s 在 80s 预算下应为快且准，政治 45s 在 30s 预算下应判慢", () => {
  const preset = getExamPreset("jiangsu-a")!;

  const da = moduleSpeedQuadrant("资料分析", 75, 90, preset);
  assert.ok(da);
  assert.equal(da.budgetSec, 80);
  assert.equal(da.quadrant, "快且准");

  const pol = moduleSpeedQuadrant("政治理论", 45, 70, preset);
  assert.ok(pol);
  assert.equal(pol.budgetSec, 30);
  assert.equal(pol.quadrant, "慢且准");

  const quantSlowWrong = moduleSpeedQuadrant("数量关系", 115, 45, preset);
  assert.ok(quantSlowWrong);
  assert.equal(quantSlowWrong.budgetSec, 100);
  assert.equal(quantSlowWrong.quadrant, "慢且错");
});
