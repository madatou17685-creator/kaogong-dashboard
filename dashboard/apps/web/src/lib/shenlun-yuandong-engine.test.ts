import test from "node:test";
import assert from "node:assert/strict";
import {
  SHENLUN_ARSENAL_CARDS,
  BAILU_THEORY_CARDS,
} from "@kg/tutorial/shenlun-arsenal";
import {
  SHENLUN_COURSE_LESSONS,
  SHENLUN_COURSE_STAGES,
} from "@kg/tutorial/shenlun-course";
import {
  analyzeEssayDraftYuanDong,
  polishSubpointYuanDong,
} from "./shenlun-yuandong-engine.ts";

test("analyzeEssayDraftYuanDong evaluates 5-paragraph structure and detects missing title", () => {
  const p = "创新是引领发展的第一动力，推动产业升级需要多方协同发力。".repeat(8);
  const fullEssay = `以创新为笔 绘就高质量发展新篇\n\n${p}\n\n${p}\n\n${p}\n\n${p}\n\n${p}`;
  const res = analyzeEssayDraftYuanDong({
    answerText: fullEssay,
    wordLimit: { min: 1000, max: 1200, label: "1000-1200字" },
    keywords: ["创新", "高质量发展"],
  });
  assert.equal(res.hasTitle, true);
  assert.equal(res.bodyParagraphCount, 5);
  assert.equal(res.paragraphs.length, 5);
  assert.ok(res.checks.some((c) => c.id === "title" && c.level === "ok"));
});

test("polishSubpointYuanDong generates genre-specific parallel subpoints", () => {
  const arg = polishSubpointYuanDong({
    thesis: "优化营商环境",
    measure: "提升政务效率",
    effect: "跑出审批加速度",
    genre: "议论文",
    style: "three-verbs",
    index: 0,
  });
  assert.equal(arg, "优化营商环境，需在提升政务效率上动真格，跑出审批加速度。");

  const policy = polishSubpointYuanDong({
    thesis: "优化营商环境",
    measure: "拓宽政企沟通",
    effect: "无",
    genre: "策论文",
    style: "three-verbs",
    index: 1,
  });
  assert.equal(policy, "优化营商环境，需要我们在拓宽政企沟通上下功夫。");
});

test("Bailu + Yuan Dong course and arsenal data baselines are complete", () => {
  assert.equal(SHENLUN_COURSE_STAGES.length, 4);
  assert.equal(SHENLUN_COURSE_LESSONS.length, 12);
  assert.equal(BAILU_THEORY_CARDS.length, 20);
  assert.ok(SHENLUN_ARSENAL_CARDS.length >= 90);
});

test("analyzeEssayDraftYuanDong enforces all dual-theme title keywords, allows rhetorical titles, and respects policy genre", () => {
  const body =
    "个人需要与社会需要在青年择业中彼此统一，顺应人民需要方能实现价值。".repeat(5);
  const partialTitleEssay = `青春何以不负个人需要？\n${body}\n${body}\n${body}\n${body}\n${body}`;
  const res = analyzeEssayDraftYuanDong({
    answerText: partialTitleEssay,
    wordLimit: { min: null, max: null, label: "1000字左右" },
    keywords: ["个人需要", "社会需要"],
    genre: "议论文",
  });
  assert.equal(res.hasTitle, true);
  // Missing second dual-theme keyword "社会需要" must warn
  assert.ok(res.checks.some((c) => c.id === "title" && c.level === "warn"));
  // "需要" in "个人需要/社会需要" must NOT trigger false countermeasure warning
  assert.ok(
    res.checks.some((c) => c.id === "argument-ratio" && c.level === "ok"),
  );

  // Policy essay (策论文) must NOT be penalized for high countermeasure ratio
  const policyBody =
    "政府应当完善制度保障。部门必须加大投入。社区应该加强治理服务。".repeat(6);
  const policyRes = analyzeEssayDraftYuanDong({
    answerText: `以政府新作为护航新职业发展\n${policyBody}\n${policyBody}\n${policyBody}\n${policyBody}\n${policyBody}`,
    wordLimit: { min: null, max: null, label: "1000字左右" },
    keywords: ["新职业", "政府新作为"],
    genre: "策论文",
  });
  assert.ok(
    policyRes.checks.some((c) => c.id === "argument-ratio" && c.level === "ok"),
  );
});
