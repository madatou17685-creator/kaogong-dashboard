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

test("diagnoseCalcEstimateTrap: 负增长减少量与超 10% 红线不给反教材处方", () => {
  // 负增长 [-10%, 0%] 求减少量正数：应给正数并推荐化除为乘，绝不给负号或推荐假设分配
  const negMag = diagnoseCalcEstimateTrap({
    stemText: "现期 B = 3528，增长率 R = -5.3%，请自行选用最顺手的速算方法求同比减少量 |X|（输入正数）：",
    answerValue: 197.4,
    userValue: 187,
    tolerance: 3,
  });
  assert.ok(negMag && negMag.includes("化除为乘"));
  assert.ok(!negMag.includes("假设分配"));
  assert.ok(!negMag.includes("-197"));

  // 负增长题干要求输入正数但用户填了负号
  const negSign = diagnoseCalcEstimateTrap({
    stemText: "现期 B = 3528，增长率 R = -5.3%，求同比减少量 |X|（输入正数）：",
    answerValue: 197.4,
    userValue: -197.4,
    tolerance: 3,
  });
  assert.ok(negSign && negSign.includes("输入正数"));

  // |R| > 10% 时一阶化除为乘：应警告越过 10% 红线，不再推荐补 r' = r - r²
  const over10 = diagnoseCalcEstimateTrap({
    stemText: "现期 B = 942，增长率 R = +22.5%，求基期量 A：",
    answerValue: 769,
    userValue: 730,
    tolerance: 3,
  });
  assert.ok(over10 && over10.includes("超过 10%"));
  assert.ok(!over10.includes("r − r²"));

  // 负增长 [-10%, -5%] 求基期填一阶近似：应提示 r' = r + r² 而非 r - r²
  const negBase = diagnoseCalcEstimateTrap({
    stemText: "现期 B = 2653，增长率 R = -8.4%，求基期量 A：",
    answerValue: 2896.3,
    userValue: 2876,
    tolerance: 5,
  });
  assert.ok(negBase && negBase.includes("r + r²"));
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
