import assert from "node:assert/strict";
import test from "node:test";
import {
  SUANSUAN_RUBRIC,
  evaluateSuansuanRubric,
  suansuanRubricFor,
} from "./rubric.ts";
import type { SuansuanSection } from "./types.ts";

test("4 节标准共 8 组，优秀/及格都与材料一致", () => {
  assert.equal(SUANSUAN_RUBRIC.length, 4);
  const expected: Record<
    SuansuanSection,
    { count: number; excellent: [number, number]; pass: [number, number] }
  > = {
    basic: { count: 14, excellent: [360, 1], pass: [420, 1] },
    divide: { count: 14, excellent: [420, 1], pass: [510, 2] },
    compare: { count: 4, excellent: [240, 1], pass: [330, 1] },
    assume: { count: 15, excellent: [1020, 3], pass: [1260, 5] },
  };
  for (const [section, values] of Object.entries(expected)) {
    const rubric = suansuanRubricFor(section as SuansuanSection, values.count);
    assert.notEqual(rubric, null, section);
    if (rubric === null) continue;
    assert.equal(rubric.questionCount, values.count);
    assert.deepEqual(
      [rubric.excellent.seconds, rubric.excellent.maxWrong],
      values.excellent,
    );
    assert.deepEqual([rubric.pass.seconds, rubric.pass.maxWrong], values.pass);
  }
});

test("题量不匹配分节时不返回标准（不评级）", () => {
  assert.equal(suansuanRubricFor("basic", 13), null);
  assert.equal(suansuanRubricFor("compare", 10), null);
  assert.equal(
    evaluateSuansuanRubric({
      section: "divide",
      count: 10,
      activeMs: 1000,
      wrongCount: 0,
    }),
    null,
  );
});

test("评级：优秀 / 及格 / 继续练（含半达标说明）", () => {
  const excellent = evaluateSuansuanRubric({
    section: "basic",
    count: 14,
    activeMs: 359_000,
    wrongCount: 1,
  });
  assert.equal(excellent?.level, "excellent");
  assert.equal(excellent?.label, "达到优秀");

  const excellentEdge = evaluateSuansuanRubric({
    section: "basic",
    count: 14,
    activeMs: 360_000,
    wrongCount: 1,
  });
  assert.equal(excellentEdge?.level, "excellent");

  const pass = evaluateSuansuanRubric({
    section: "basic",
    count: 14,
    activeMs: 400_000,
    wrongCount: 1,
  });
  assert.equal(pass?.level, "pass");
  assert.equal(pass?.label, "达到及格");

  const timeOnly = evaluateSuansuanRubric({
    section: "basic",
    count: 14,
    activeMs: 400_000,
    wrongCount: 2,
  });
  assert.equal(timeOnly?.level, "keep");
  assert.equal(timeOnly?.label, "继续练");
  assert.equal(timeOnly?.detail, "用时达标、错题超标");

  const wrongOnly = evaluateSuansuanRubric({
    section: "basic",
    count: 14,
    activeMs: 421_000,
    wrongCount: 1,
  });
  assert.equal(wrongOnly?.level, "keep");
  assert.equal(wrongOnly?.detail, "错题达标、用时超标");

  const neither = evaluateSuansuanRubric({
    section: "basic",
    count: 14,
    activeMs: 500_000,
    wrongCount: 3,
  });
  assert.equal(neither?.level, "keep");
  assert.equal(neither?.detail, "用时与错题均未达标");
});

test("其他分节边界：divide / compare / assume", () => {
  assert.equal(
    evaluateSuansuanRubric({
      section: "divide",
      count: 14,
      activeMs: 510_000,
      wrongCount: 2,
    })?.label,
    "达到及格",
  );
  assert.equal(
    evaluateSuansuanRubric({
      section: "divide",
      count: 14,
      activeMs: 511_000,
      wrongCount: 2,
    })?.detail,
    "错题达标、用时超标",
  );
  assert.equal(
    evaluateSuansuanRubric({
      section: "compare",
      count: 4,
      activeMs: 240_000,
      wrongCount: 1,
    })?.level,
    "excellent",
  );
  assert.equal(
    evaluateSuansuanRubric({
      section: "assume",
      count: 15,
      activeMs: 1020_000,
      wrongCount: 3,
    })?.level,
    "excellent",
  );
  assert.equal(
    evaluateSuansuanRubric({
      section: "assume",
      count: 15,
      activeMs: 1260_000,
      wrongCount: 5,
    })?.label,
    "达到及格",
  );
});
