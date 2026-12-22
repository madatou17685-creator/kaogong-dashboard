import test from "node:test";
import assert from "node:assert/strict";
import { diagnoseCalcEstimateTrap } from "./calc-diagnostics.ts";
import { suansuanStepDemo, suansuanTutorialLinkForType } from "@kg/suansuan";

test("diagnoseCalcEstimateTrap: 识别增长量漏除 (1+R) 与基期符号算反", () => {
  const bxrTrap = diagnoseCalcEstimateTrap({
    stemText: "已知本期 B = 640，增速 R = 25%，求同比增长量 X。",
    answerValue: 128,
    userValue: 160,
    tolerance: 5,
  });
  assert.ok(bxrTrap && bxrTrap.includes("漏除了 (1+R)"));

  const flippedBase = diagnoseCalcEstimateTrap({
    stemText: "已知本期 B = 588，增速 R = 12.8%，求基期量 A。",
    answerValue: 521,
    userValue: 663,
    tolerance: 6,
  });
  assert.ok(flippedBase && flippedBase.includes("符号算反"));

  const firstOrderOnly = diagnoseCalcEstimateTrap({
    stemText: "已知本期 B = 1000，增速 R = 10%，求基期量 A。",
    answerValue: 909,
    userValue: 900,
    tolerance: 4,
  });
  assert.ok(firstOrderOnly && firstOrderOnly.includes("二阶修正"));
});

test("suansuanStepDemo & suansuanTutorialLinkForType: 为假设分配输出具体首步与正确回链", () => {
  const demo = suansuanStepDemo({
    id: "q-assume-1",
    cohort: 62,
    assignment: 1,
    section: "assume",
    index: 1,
    source: { workbookPdfPage: 3, workbookPrintedPage: 2, answerPdfPage: 1 },
    answerSource: "key",
    type: "assume",
    current: 676,
    ratePct: 6,
    answerA: 638,
    answerX: 38,
    exactA: 637.7358,
    keyStatus: "matched",
  });
  assert.ok(demo.includes("假设分配") && demo.includes("676"));

  const link = suansuanTutorialLinkForType("assume");
  assert.equal(link.href, "/tutorials/ziliaofenxi/zlx-c2-p4");
  assert.equal(
    suansuanTutorialLinkForType("compare").href,
    "/tutorials/ziliaofenxi/zlx-c6-p1",
  );
});
