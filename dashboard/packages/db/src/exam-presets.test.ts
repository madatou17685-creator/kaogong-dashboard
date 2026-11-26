import test from "node:test";
import assert from "node:assert/strict";
import { openTestDb } from "./testing.ts";
import {
  EXAM_PRESETS,
  applyExamPreset,
  getExamPreset,
  resolveExamPresetByName,
} from "./exam-presets.ts";
import { loadActiveBlueprint } from "./queries/priority.ts";
import { weightedProjectionScore } from "./queries/projection.ts";

test("exam-presets: 每个预设一级模块题量之和等于 totalQuestions 且子行不超过父行", () => {
  for (const preset of EXAM_PRESETS) {
    const topSum = preset.modules
      .filter((m) => m.parentModule === null)
      .reduce((sum, m) => sum + m.questionCount, 0);
    assert.equal(
      topSum,
      preset.totalQuestions,
      `${preset.id} top-level questionCount sum mismatch`,
    );

    for (const parent of preset.modules) {
      if (parent.parentModule !== null) continue;
      const children = preset.modules.filter(
        (m) => m.parentModule === parent.module,
      );
      const childSum = children.reduce((sum, c) => sum + c.questionCount, 0);
      assert.ok(
        childSum <= parent.questionCount,
        `${preset.id} child sum exceeds parent ${parent.module}`,
      );
    }
  }
});

test("exam-presets: resolveExamPresetByName 与 applyExamPreset 单事务切换并复核", () => {
  assert.equal(resolveExamPresetByName("国考行政执法").id, "guokao-zhifa");
  assert.equal(resolveExamPresetByName("浙江省考（A类）").id, "zhejiang-a");
  assert.equal(resolveExamPresetByName(undefined).id, "jiangsu-a");
  assert.equal(getExamPreset("unknown"), null);

  const db = openTestDb();
  const zj = applyExamPreset(db, "zhejiang-a");
  assert.equal(zj.name, "浙江省考（A类）");
  assert.equal(zj.totalQuestions, 120);
  const bpZj = loadActiveBlueprint(db);
  assert.equal(bpZj.name, "浙江省考（A类）");
  assert.equal(bpZj.totalQuestions, 120);
  assert.equal(bpZj.modules.length, 6);
  assert.deepEqual(
    bpZj.modules.map((m) => [m.module, m.questionCount]),
    [
      ["政治理论", 10],
      ["常识判断", 10],
      ["言语理解与表达", 25],
      ["数量关系", 20],
      ["判断推理", 40],
      ["资料分析", 15],
    ],
  );
  assert.equal(
    bpZj.modules.some((m) => m.module === "数字推理"),
    false,
  );

  const gk = applyExamPreset(db, "guokao-zhifa");
  assert.equal(gk.name, "国考行政执法");
  assert.equal(gk.totalQuestions, 130);
  const bpGk = loadActiveBlueprint(db);
  assert.equal(bpGk.modules.length, 6);

  const js = applyExamPreset(db, "jiangsu-a");
  assert.equal(js.totalQuestions, 135);
  assert.equal(loadActiveBlueprint(db).modules.length, 7);
  db.close();
});

test("weightedProjectionScore: 按权重归一化折算分", () => {
  const score = weightedProjectionScore([
    { questionCount: 10, accuracy: 0.5, weight: 0.5 },
    { questionCount: 10, accuracy: 1.0, weight: 1.5 },
  ]);
  // (10*0.5*0.5 + 10*1.5*1.0) / (10*0.5 + 10*1.5) * 100 = 17.5 / 20 * 100 = 87.5
  assert.ok(Math.abs(score - 87.5) < 1e-9);
});
