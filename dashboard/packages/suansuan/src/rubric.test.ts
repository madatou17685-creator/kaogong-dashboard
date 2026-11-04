import assert from "node:assert/strict";
import test from "node:test";
import {
  SUANSUAN_RUBRIC,
  evaluateSuansuanRubric,
  suansuanRubricFor,
} from "./rubric.ts";
import type { SuansuanSection } from "./types.ts";

test("4 节标准：material 与 PDF 一致，web = material + 题量×输入补偿", () => {
  assert.equal(SUANSUAN_RUBRIC.length, 4);
  const expected: Record<
    SuansuanSection,
    {
      count: number;
      overhead: number;
      material: { excellent: [number, number]; pass: [number, number] };
      web: { excellent: [number, number]; pass: [number, number] };
    }
  > = {
    basic: {
      count: 14,
      overhead: 5,
      material: { excellent: [360, 1], pass: [420, 1] },
      web: { excellent: [430, 1], pass: [490, 1] },
    },
    divide: {
      count: 14,
      overhead: 5,
      material: { excellent: [420, 1], pass: [510, 2] },
      web: { excellent: [490, 1], pass: [580, 2] },
    },
    compare: {
      count: 4,
      overhead: 1,
      material: { excellent: [240, 1], pass: [330, 1] },
      web: { excellent: [244, 1], pass: [334, 1] },
    },
    assume: {
      count: 15,
      overhead: 10,
      material: { excellent: [1020, 3], pass: [1260, 5] },
      web: { excellent: [1170, 3], pass: [1410, 5] },
    },
  };
  for (const [section, values] of Object.entries(expected)) {
    const rubric = suansuanRubricFor(section as SuansuanSection, values.count);
    assert.notEqual(rubric, null, section);
    if (rubric === null) continue;
    assert.equal(rubric.questionCount, values.count);
    assert.equal(rubric.inputOverheadSeconds, values.overhead);
    assert.deepEqual(
      [rubric.material.excellent.seconds, rubric.material.excellent.maxWrong],
      values.material.excellent,
    );
    assert.deepEqual(
      [rubric.material.pass.seconds, rubric.material.pass.maxWrong],
      values.material.pass,
    );
    assert.deepEqual(
      [rubric.web.excellent.seconds, rubric.web.excellent.maxWrong],
      values.web.excellent,
    );
    assert.deepEqual(
      [rubric.web.pass.seconds, rubric.web.pass.maxWrong],
      values.web.pass,
    );
    assert.equal(
      rubric.web.excellent.seconds,
      rubric.material.excellent.seconds + values.count * values.overhead,
    );
    assert.equal(
      rubric.web.pass.seconds,
      rubric.material.pass.seconds + values.count * values.overhead,
    );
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

test("评级：网页优秀 / 网页及格 / 继续练（含半达标说明）", () => {
  const excellent = evaluateSuansuanRubric({
    section: "basic",
    count: 14,
    activeMs: 359_000,
    wrongCount: 1,
  });
  assert.equal(excellent?.level, "excellent");
  assert.equal(excellent?.label, "达到优秀");
  assert.equal(excellent?.detail, "用时与错题均达到网页优秀标准");

  const excellentEdge = evaluateSuansuanRubric({
    section: "basic",
    count: 14,
    activeMs: 430_000,
    wrongCount: 1,
  });
  assert.equal(excellentEdge?.level, "excellent");

  const materialPassOnly = evaluateSuansuanRubric({
    section: "basic",
    count: 14,
    activeMs: 450_000,
    wrongCount: 1,
  });
  assert.equal(materialPassOnly?.level, "pass");
  assert.equal(materialPassOnly?.label, "达到及格");

  const passEdge = evaluateSuansuanRubric({
    section: "basic",
    count: 14,
    activeMs: 490_000,
    wrongCount: 1,
  });
  assert.equal(passEdge?.level, "pass");
  assert.equal(passEdge?.detail, "用时与错题均达到网页及格标准");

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
    activeMs: 491_000,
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
      activeMs: 580_000,
      wrongCount: 2,
    })?.level,
    "pass",
  );
  assert.equal(
    evaluateSuansuanRubric({
      section: "divide",
      count: 14,
      activeMs: 581_000,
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
      section: "compare",
      count: 4,
      activeMs: 244_000,
      wrongCount: 1,
    })?.level,
    "excellent",
  );
  assert.equal(
    evaluateSuansuanRubric({
      section: "compare",
      count: 4,
      activeMs: 334_000,
      wrongCount: 1,
    })?.level,
    "pass",
  );
  assert.equal(
    evaluateSuansuanRubric({
      section: "compare",
      count: 4,
      activeMs: 335_000,
      wrongCount: 1,
    })?.detail,
    "错题达标、用时超标",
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
      activeMs: 1170_000,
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
  assert.equal(
    evaluateSuansuanRubric({
      section: "assume",
      count: 15,
      activeMs: 1410_000,
      wrongCount: 5,
    })?.level,
    "pass",
  );
  assert.equal(
    evaluateSuansuanRubric({
      section: "assume",
      count: 15,
      activeMs: 1411_000,
      wrongCount: 5,
    })?.detail,
    "错题达标、用时超标",
  );
});
