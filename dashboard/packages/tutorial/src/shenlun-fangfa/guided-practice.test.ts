import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  SHENLUN_GUIDES,
  buildShenlunGuideBankIndex,
  buildShenlunGuidedProjection,
  getShenlunGuide,
  getShenlunGuideForPage,
  isShenlunGuideAvailable,
  validateShenlunGuideBlocks,
  validateShenlunGuides,
  type ShenlunGuideDefinition,
} from "./guided-practice.ts";
import {
  buildShenlunBankQuestion,
  parseShenlunBankPaperSource,
  parseShenlunBankQuestionSource,
  type ShenlunBankPaper,
} from "../shenlun-bank.ts";
import { buildShenlunFangfaContent } from "./build.ts";

const PAPER_SOURCE_DIR = new URL("../shenlun-bank/source/papers/", import.meta.url);
const QUESTION_SOURCE_DIR = new URL(
  "../shenlun-bank/source/questions/",
  import.meta.url,
);

function loadSnapshot(paperId: string, questionId: string) {
  const paperRaw = JSON.parse(
    readFileSync(new URL(`${paperId}.json`, PAPER_SOURCE_DIR), "utf8"),
  ) as unknown;
  const questionRaw = JSON.parse(
    readFileSync(
      new URL(`${paperId}-${questionId}.json`, QUESTION_SOURCE_DIR),
      "utf8",
    ),
  ) as unknown;
  const paperParsed = parseShenlunBankPaperSource(paperRaw);
  assert.equal(paperParsed.ok, true, paperParsed.errors.join("；"));
  assert.ok(paperParsed.paper);
  const questionParsed = parseShenlunBankQuestionSource(questionRaw);
  assert.equal(questionParsed.ok, true, questionParsed.errors.join("；"));
  assert.ok(questionParsed.source);
  const built = buildShenlunBankQuestion(questionParsed.source, paperParsed.paper);
  assert.equal(built.ok, true, built.errors.join("；"));
  assert.ok(built.entry);
  const paper: ShenlunBankPaper = {
    paperId: paperParsed.paper.paperId,
    year: paperParsed.paper.year,
    title: paperParsed.paper.title,
    province: paperParsed.paper.province,
    materials: paperParsed.paper.materials,
    questionKeys: [built.entry.questionKey],
    complete: false,
    missingQuestionIds: paperParsed.paper.questionIds.filter(
      (entryQuestionId) => entryQuestionId !== questionId,
    ),
  };
  return { paper, entry: built.entry };
}

function loadQ1() {
  return loadSnapshot("jiangsu-a-2025", "q1");
}

function cloneGuide(guide: ShenlunGuideDefinition): ShenlunGuideDefinition {
  return structuredClone(guide);
}

test("注册表：7 条 guide，7 节全部可带做", () => {
  assert.equal(SHENLUN_GUIDES.length, 7);
  const available = SHENLUN_GUIDES.filter(isShenlunGuideAvailable);
  assert.deepEqual(
    available.map((guide) => guide.guideId),
    [
      "slm-03-q1-review",
      "slm-04-q1-reading",
      "slm-06-q1-summary",
      "slm-07-q2-analysis",
      "slm-09-q3-briefing",
      "slm-13-q4-opening",
      "slm-14-q4-argument",
    ],
  );
  assert.deepEqual(
    SHENLUN_GUIDES.filter((guide) => !isShenlunGuideAvailable(guide)),
    [],
  );
  assert.equal(getShenlunGuideForPage("slm-06")?.guideId, "slm-06-q1-summary");
  assert.equal(getShenlunGuideForPage("slm-07")?.guideId, "slm-07-q2-analysis");
  assert.equal(getShenlunGuideForPage("slm-09")?.guideId, "slm-09-q3-briefing");
  assert.equal(getShenlunGuideForPage("slm-13")?.guideId, "slm-13-q4-opening");
  assert.equal(getShenlunGuideForPage("slm-14")?.guideId, "slm-14-q4-argument");
  assert.ok((getShenlunGuide("slm-09-q3-briefing")?.steps.length ?? 0) > 0);
  assert.ok((getShenlunGuide("slm-13-q4-opening")?.steps.length ?? 0) > 0);
  assert.ok((getShenlunGuide("slm-14-q4-argument")?.steps.length ?? 0) > 0);
});

test("Q1 三节共享同一 questionKey 与实战链接", () => {
  const guides = ["slm-03-q1-review", "slm-04-q1-reading", "slm-06-q1-summary"].map(
    (guideId) => getShenlunGuide(guideId),
  );
  for (const guide of guides) {
    assert.ok(guide);
    assert.equal(guide.questionKey, "jiangsu-a-2025/q1");
    assert.equal(guide.practiceHref, "/shenlun/q/jiangsu-a-2025/q1");
    assert.ok(guide.steps.length >= 4 && guide.steps.length <= 6);
  }
});

test("结构校验通过：步骤数、提示、选项解析、排序答案完整", () => {
  assert.deepEqual(validateShenlunGuides(), []);
  for (const guide of SHENLUN_GUIDES.filter(isShenlunGuideAvailable)) {
    for (const step of guide.steps) {
      assert.equal(step.hints.length, 2);
      assert.ok(step.sample.trim().length > 0);
      assert.ok(step.methodExplanation.trim().length > 0);
      if (step.kind === "single" || step.kind === "multiple") {
        for (const option of step.options) {
          assert.ok(option.note.trim().length > 0);
        }
      }
      if (step.kind === "sort") {
        assert.deepEqual(
          [...step.correctOrder].sort(),
          step.items.map((item) => item.id).sort(),
        );
      }
    }
  }
});

test("材料可达性：每一步要么有精读段落，要么写明为何不需要材料", () => {
  for (const guide of SHENLUN_GUIDES.filter(isShenlunGuideAvailable)) {
    for (const step of guide.steps) {
      const hasMaterial = step.focusParagraphIds.length > 0;
      const hasNote = (step.materialNote ?? "").trim().length > 0;
      assert.notEqual(
        hasMaterial,
        hasNote,
        `${guide.guideId}/${step.stepId} 必须二选一：有材料段落，或有 materialNote`,
      );
    }
  }
});

test("slm-06 排序步骤能凭材料完成：五段对应五个地区首次出现", () => {
  const { paper, entry } = loadQ1();
  const guide = getShenlunGuide("slm-06-q1-summary");
  assert.ok(guide);
  const sortStep = guide.steps.find((step) => step.stepId === "slm-06-s3");
  assert.ok(sortStep);
  assert.equal(sortStep.kind, "sort");
  assert.deepEqual(sortStep.focusParagraphIds, [
    "m1-p1",
    "m1-p6",
    "m2-p1",
    "m3-p1",
    "m4-p1",
  ]);

  const built = buildShenlunGuidedProjection(guide, paper, entry);
  assert.equal(built.error, null);
  const projection = built.projection;
  assert.ok(projection);
  const paragraphById = new Map<string, string>();
  for (const material of projection.materials) {
    for (const paragraph of material.paragraphs) {
      paragraphById.set(paragraph.paragraphId, paragraph.text);
    }
  }
  const focusTexts = sortStep.focusParagraphIds.map(
    (paragraphId) => paragraphById.get(paragraphId) ?? "",
  );
  for (const [index, region] of ["南京", "西安", "山西", "自贡", "苏州"].entries()) {
    assert.ok(
      focusTexts[index]?.includes(region),
      `第 ${index + 1} 段应出现${region}`,
    );
  }
});

test("题库引用校验：7 节 questionKey / paragraphId / pointId 全部命中", () => {
  const snapshots = [
    loadSnapshot("jiangsu-a-2025", "q1"),
    loadSnapshot("jiangsu-a-2023", "q2"),
    loadSnapshot("jiangsu-a-2025", "q3"),
    loadSnapshot("jiangsu-a-2025", "q4"),
  ];
  const index = buildShenlunGuideBankIndex(snapshots);
  assert.deepEqual(validateShenlunGuides(SHENLUN_GUIDES, index), []);
});

test("错误 paragraphId / pointId 能被校验捕获", () => {
  const { paper, entry } = loadQ1();
  const index = buildShenlunGuideBankIndex([{ paper, entry }]);
  const guide = cloneGuide(SHENLUN_GUIDES[2] as ShenlunGuideDefinition);
  const first = guide.steps[0];
  assert.ok(first);
  first.focusParagraphIds = ["m9-p9"];

  const problems = validateShenlunGuides([guide, ...SHENLUN_GUIDES.slice(1)], index);
  assert.ok(
    problems.some((problem) => problem.includes("m9-p9")),
    problems.join("；"),
  );

  const pointGuide = cloneGuide(SHENLUN_GUIDES[2] as ShenlunGuideDefinition);
  const pointStep = pointGuide.steps[0];
  assert.ok(pointStep);
  pointStep.relatedPointIds = ["q1-p99"];
  const pointProblems = validateShenlunGuides(
    [pointGuide, ...SHENLUN_GUIDES.slice(1)],
    index,
  );
  assert.ok(
    pointProblems.some((problem) => problem.includes("q1-p99")),
    pointProblems.join("；"),
  );
});

test("校验能捕获「有题无材」且没有 materialNote 的步骤", () => {
  const guide = cloneGuide(SHENLUN_GUIDES[0] as ShenlunGuideDefinition);
  const step = guide.steps.find(
    (candidate) => candidate.focusParagraphIds.length === 0,
  );
  assert.ok(step);
  step.focusParagraphIds = [];
  step.materialNote = undefined;

  const problems = validateShenlunGuides([
    guide,
    ...SHENLUN_GUIDES.slice(1),
  ]);
  assert.ok(
    problems.some((problem) => problem.includes("materialNote")),
    problems.join("；"),
  );
});

test("投影：题干、材料、证据和参考答案来自题库，不在脚本里复制", () => {
  const { paper, entry } = loadQ1();
  const guide = getShenlunGuide("slm-06-q1-summary");
  assert.ok(guide);
  const built = buildShenlunGuidedProjection(guide, paper, entry);
  assert.equal(built.error, null);
  assert.ok(built.projection);
  const projection = built.projection;
  assert.equal(projection.question.prompt, entry.question.prompt);
  assert.deepEqual(
    projection.materials.map((material) => material.materialId),
    ["m1", "m2", "m3", "m4"],
  );
  assert.equal(projection.references.length, entry.question.references.length);
  const evidenceStep = projection.steps.find(
    (step) => step.relatedPointIds.length > 0,
  );
  assert.ok(evidenceStep);
  assert.ok(evidenceStep.evidence.length > 0);
  assert.ok(
    evidenceStep.evidence.some((point) => point.quotes.length > 0),
    "证据要点应带题库 quote",
  );
  assert.equal(projection.guideTotal, 7);
  assert.equal(projection.guideAvailable, 7);
});

test("投影：错误引用返回中文错误，不生成 mock", () => {
  const { paper, entry } = loadQ1();
  const guide = cloneGuide(SHENLUN_GUIDES[2] as ShenlunGuideDefinition);
  const step = guide.steps[0];
  assert.ok(step);
  step.focusParagraphIds = ["m1-p999"];
  const built = buildShenlunGuidedProjection(guide, paper, entry);
  assert.equal(built.projection, null);
  assert.ok(built.error?.includes("m1-p999"), built.error ?? "");
});

test("draft 步骤没有自动正误、答案或评分字段", () => {
  for (const guide of SHENLUN_GUIDES) {
    for (const step of guide.steps) {
      if (step.kind !== "draft") continue;
      const record = step as unknown as Record<string, unknown>;
      assert.equal("answer" in record, false);
      assert.equal("answers" in record, false);
      assert.equal("correct" in record, false);
      assert.equal("score" in record, false);
      assert.equal("options" in record, false);
      assert.ok(step.selfCheck.length > 0);
    }
  }
});

test("页面块：slm-03/04/06/07/09/13/14 各 1 个带做块，guideId 与页面一致", () => {
  const content = buildShenlunFangfaContent();
  for (const pageId of [
    "slm-03",
    "slm-04",
    "slm-06",
    "slm-07",
    "slm-09",
    "slm-13",
    "slm-14",
  ]) {
    const page = content.pages.find((entry) => entry.id === pageId);
    assert.ok(page);
    const blocks = page.blocks.filter((block) => block.type === "shenlun-guided");
    assert.equal(blocks.length, 1, `${pageId} 应只有 1 个带做块`);
    const block = blocks[0];
    assert.ok(block && block.type === "shenlun-guided");
    const guide = getShenlunGuideForPage(pageId);
    assert.ok(guide);
    assert.equal(block.guideId, guide.guideId);
    assert.equal(guide.blockId, block.id);
  }
  assert.deepEqual(validateShenlunGuideBlocks(content.pages), []);
});

test("页面块：guide 与页面不匹配会被捕获", () => {
  const content = buildShenlunFangfaContent();
  const pages = content.pages.map((page) =>
    page.id === "slm-03"
      ? {
          ...page,
          blocks: page.blocks.map((block) =>
            block.type === "shenlun-guided"
              ? { ...block, guideId: "slm-06-q1-summary" }
              : block,
          ),
        }
      : page,
  );
  const problems = validateShenlunGuideBlocks(pages);
  assert.ok(
    problems.some((problem) => problem.includes("slm-03")),
    problems.join("；"),
  );
});
