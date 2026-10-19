import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidExamDate,
  validateBlueprintEdit,
} from "./blueprint-edit.ts";
import type {
  BlueprintEditCurrent,
  BlueprintEditInput,
} from "./blueprint-edit.ts";

const CURRENT: BlueprintEditCurrent = {
  totalQuestions: 90,
  modules: [
    { module: "政治理论", parentModule: null, questionCount: 8, targetAccuracy: 65 },
    { module: "常识判断", parentModule: null, questionCount: 7, targetAccuracy: 65 },
    { module: "言语理解与表达", parentModule: null, questionCount: 15, targetAccuracy: 82 },
    { module: "数量关系", parentModule: null, questionCount: 15, targetAccuracy: 65 },
    { module: "数字推理", parentModule: "数量关系", questionCount: 5, targetAccuracy: 65 },
    { module: "判断推理", parentModule: null, questionCount: 25, targetAccuracy: 75 },
    { module: "科学推理", parentModule: "判断推理", questionCount: 5, targetAccuracy: 75 },
    { module: "资料分析", parentModule: null, questionCount: 20, targetAccuracy: 88 },
  ],
};

function inputs(
  mutate?: (rows: BlueprintEditInput[]) => void,
): BlueprintEditInput[] {
  const rows = CURRENT.modules.map((module) => ({
    module: module.module,
    questionCount: module.questionCount,
    targetAccuracy: module.targetAccuracy,
  }));
  mutate?.(rows);
  return rows;
}

test("blueprint: 合法 8 行通过", () => {
  assert.deepEqual(validateBlueprintEdit(CURRENT, inputs()), []);
});

test("blueprint: 一级合计 91 ≠ 90 → 总计错误", () => {
  const errors = validateBlueprintEdit(
    CURRENT,
    inputs((rows) => {
      rows[0]!.questionCount = 9;
    }),
  );
  assert.equal(errors.length, 1);
  assert.equal(errors[0]?.module, "总计");
  assert.match(errors[0]?.message ?? "", /91 ≠ 90/);
});

test("blueprint: 数字推理 16 > 数量 15 → 父行错误", () => {
  const errors = validateBlueprintEdit(
    CURRENT,
    inputs((rows) => {
      rows[4]!.questionCount = 16;
    }),
  );
  assert.ok(
    errors.some(
      (e) =>
        e.module === "数量关系" &&
        e.field === "questionCount" &&
        /子行合计 16 超过父行 15/.test(e.message),
    ),
    JSON.stringify(errors),
  );
});

test("blueprint: target 101 → 行级错误，不叠加合计", () => {
  const errors = validateBlueprintEdit(
    CURRENT,
    inputs((rows) => {
      rows[0]!.targetAccuracy = 101;
    }),
  );
  assert.equal(errors.length, 1);
  assert.equal(errors[0]?.module, "政治理论");
  assert.equal(errors[0]?.field, "targetAccuracy");
});

test("blueprint: 缺少/未知/重复模块都被拒绝", () => {
  const missing = validateBlueprintEdit(CURRENT, inputs().slice(0, 7));
  assert.ok(missing.some((e) => /缺少模块/.test(e.message)));

  const unknown = validateBlueprintEdit(
    CURRENT,
    inputs((rows) => {
      rows[0]!.module = "不存在的模块";
    }),
  );
  assert.ok(unknown.some((e) => /未知模块/.test(e.message)));

  const duplicate = validateBlueprintEdit(
    CURRENT,
    inputs((rows) => {
      rows[1]!.module = rows[0]!.module;
    }),
  );
  assert.ok(duplicate.some((e) => /模块重复/.test(e.message)));
});

test("blueprint: question_count 0 / 1.5 / null 被拒绝", () => {
  for (const bad of [0, 1.5, null]) {
    const errors = validateBlueprintEdit(
      CURRENT,
      inputs((rows) => {
        rows[1]!.questionCount = bad;
      }),
    );
    assert.ok(
      errors.some(
        (e) =>
          e.module === "常识判断" && e.field === "questionCount",
      ),
      `bad=${String(bad)} ${JSON.stringify(errors)}`,
    );
  }
});

test("examDate: 合法日期/空通过，非法日期拒绝", () => {
  assert.equal(isValidExamDate(null), true);
  assert.equal(isValidExamDate(""), true);
  assert.equal(isValidExamDate("2026-12-06"), true);
  assert.equal(isValidExamDate("2026-2-1"), false);
  assert.equal(isValidExamDate("2026-02-31"), false);
  assert.equal(isValidExamDate("2026-13-01"), false);
  assert.equal(isValidExamDate("not-a-date"), false);
});
