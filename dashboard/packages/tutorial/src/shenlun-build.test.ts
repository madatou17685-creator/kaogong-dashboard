import test from "node:test";
import assert from "node:assert/strict";
import { isBlockOfType } from "./raw-types.ts";
import {
  SHENLUN_PAGE_IDS,
  buildShenlunOutline,
  buildShenlunPages,
  computeShenlunContentCounts,
  computeShenlunQuestionHash,
  findShenlunPlaceholders,
  findShenlunQuoteMatches,
  parseShenlunPaper,
  resolveShenlunQuote,
  type ShenlunPaper,
} from "./shenlun-build.ts";

function fixture(): Record<string, unknown> {
  return {
    schemaVersion: 1,
    paperId: "test-paper",
    title: "TEST 申论卷",
    examType: "江苏省考",
    paperCategory: "A类",
    year: 2025,
    sourceKind: "recollection",
    sourceName: "TEST 来源",
    sourceUrl: null,
    rightsConfirmed: true,
    rightsNote: "TEST 权利说明",
    materials: [
      {
        materialId: "test-m1",
        ordinal: 1,
        label: "给定资料 1",
        title: null,
        paragraphs: [
          {
            paragraphId: "test-m1-p1",
            text: "TEST 材料第一段，包含关键句。",
          },
        ],
      },
    ],
    questions: [
      {
        questionId: "test-q1",
        ordinal: 1,
        questionType: "归纳概括",
        sourceQuestionType: "归纳概括",
        title: "TEST 题",
        prompt: "TEST 题干",
        requirements: ["TEST 要求"],
        wordLimit: { min: null, max: 250, label: "不超过250字" },
        maxScore: 20,
        materialIds: ["test-m1"],
        references: [
          {
            referenceId: "test-q1-r1",
            organization: "TEST 机构 A",
            answerText: "TEST 答案 A",
            sourceName: "TEST 来源 A",
            sourceUrl: null,
            sourceKind: "institution",
            independence: "same-source",
            referenceGroup: "test-group",
            reviewed: true,
            notes: null,
          },
          {
            referenceId: "test-q1-r2",
            organization: "TEST 机构 B",
            answerText: "TEST 答案 B",
            sourceName: "TEST 来源 B",
            sourceUrl: null,
            sourceKind: "teacher",
            independence: "same-source",
            referenceGroup: "test-group",
            reviewed: true,
            notes: null,
          },
        ],
        rubric: {
          rubricVersion: "test-v1",
          points: [
            {
              pointId: "test-q1-p1",
              label: "TEST 评分点",
              materialEvidence: [
                {
                  materialId: "test-m1",
                  paragraphId: "test-m1-p1",
                  quote: "关键句",
                  occurrence: null,
                },
              ],
              referenceIds: ["test-q1-r1", "test-q1-r2"],
              note: null,
            },
          ],
        },
      },
    ],
  };
}

function parseFixture(): ShenlunPaper {
  const result = parseShenlunPaper(fixture());
  assert.equal(result.ok, true, result.errors.join("；"));
  assert.ok(result.paper);
  return result.paper;
}

test("合法 paper 解析通过并给出 M/Q/R/points/pages", () => {
  const paper = parseFixture();
  const counts = computeShenlunContentCounts(paper);
  assert.deepEqual(counts, {
    materials: 1,
    paragraphs: 1,
    questions: 1,
    references: 2,
    reviewedReferences: 2,
    rubricPoints: 1,
    pages: 4,
    totalPages: 6,
    referenceGroups: 1,
  });
});

test("页面投影：21 页结构（此处 1 题 fixture 为 6 页），方法块从 course.ts 只读投影", () => {
  const paper = parseFixture();
  const pages = buildShenlunPages(paper);
  assert.equal(pages.length, 6);
  assert.deepEqual(
    pages.map((page) => page.id),
    [
      SHENLUN_PAGE_IDS.overview,
      SHENLUN_PAGE_IDS.material(1),
      SHENLUN_PAGE_IDS.method(1),
      SHENLUN_PAGE_IDS.practice(1),
      SHENLUN_PAGE_IDS.reviewGuide(1),
      SHENLUN_PAGE_IDS.review,
    ],
  );

  const materialPage = pages[1];
  const materialBlock = materialPage?.blocks[0];
  assert.ok(materialBlock && isBlockOfType(materialBlock, "shenlun-material"));
  assert.equal(
    materialBlock.paragraphs[0]?.text,
    "TEST 材料第一段，包含关键句。",
  );

  const methodPage = pages[2];
  const bridgeBlock = methodPage?.blocks[0];
  assert.ok(bridgeBlock && isBlockOfType(bridgeBlock, "shenlun-method-bridge"));
  assert.equal(bridgeBlock.methodPageId, "slm-06");
  assert.equal(bridgeBlock.methodPageTitle, "归纳概括题");
  assert.deepEqual(bridgeBlock.sourceBlockIds, [
    "slm-06-prose",
    "slm-06-rules",
    "slm-06-flow",
  ]);
  assert.equal(bridgeBlock.practicePageId, SHENLUN_PAGE_IDS.practice(1));
  const projectedBlocks = methodPage?.blocks.slice(1) ?? [];
  assert.deepEqual(
    projectedBlocks.map((block) => block.id),
    bridgeBlock.sourceBlockIds,
  );
  assert.equal(
    projectedBlocks.some((block) => block.type === "example-reveal"),
    false,
  );

  const practicePage = pages[3];
  const practiceBlock = practicePage?.blocks[0];
  assert.ok(practiceBlock && isBlockOfType(practiceBlock, "shenlun-practice"));
  assert.equal(practiceBlock.questionHash.length, 64);
  assert.equal(practiceBlock.materials[0]?.pageId, SHENLUN_PAGE_IDS.material(1));
  assert.equal(practiceBlock.materials[0]?.paragraphs[0]?.paragraphId, "test-m1-p1");
  assert.equal(practiceBlock.references.length, 2);

  const reviewGuidePage = pages[4];
  const reviewGuideBlock = reviewGuidePage?.blocks[0];
  assert.ok(
    reviewGuideBlock &&
      isBlockOfType(reviewGuideBlock, "shenlun-review-guide"),
  );
  assert.deepEqual(reviewGuideBlock.relatedMethodPageIds, [
    "slm-06",
    "slm-16",
  ]);
  assert.equal(reviewGuideBlock.relatedMethodTitles["slm-06"], "归纳概括题");
  assert.equal(
    reviewGuideBlock.relatedMethodTitles["slm-16"],
    "错题库：记录、归因与复发提醒",
  );
  assert.equal(reviewGuideBlock.practicePageId, SHENLUN_PAGE_IDS.practice(1));

  const reviewPage = pages[5];
  const reviewBlock = reviewPage?.blocks[0];
  assert.ok(reviewBlock && isBlockOfType(reviewBlock, "shenlun-review"));
  assert.deepEqual(reviewBlock.referenceGroups, ["test-group"]);
  assert.equal(reviewBlock.questions[0]?.referenceCount, 2);

  const outline = buildShenlunOutline(paper);
  assert.equal(outline.pages.length, 6);
  assert.equal(outline.defaultPageId, SHENLUN_PAGE_IDS.overview);
  const practiceChapter = outline.toc.find(
    (node) => node.title === "逐题训练",
  );
  assert.deepEqual(
    practiceChapter?.children?.map((child) => child.pageId),
    [
      SHENLUN_PAGE_IDS.method(1),
      SHENLUN_PAGE_IDS.practice(1),
      SHENLUN_PAGE_IDS.reviewGuide(1),
    ],
  );
});

test("大作文篇章维度进入练习页与复盘投影，引用仍须可解析", () => {
  const raw = fixture();
  const question = (raw.questions as Array<Record<string, unknown>>)[0];
  assert.ok(question);
  question.questionType = "综合写作";
  question.sourceQuestionType = "大作文";
  const rubric = question.rubric as Record<string, unknown>;
  rubric.reviewMode = "essay";
  rubric.essayCriteria = [
    {
      criterionId: "test-e1",
      label: "审题与立意",
      description: "TEST 总论点必须扣题",
      prompts: ["TEST 能否一句话说清总论点"],
      referenceIds: ["test-q1-r1"],
    },
  ];

  const paper = parseShenlunPaper(raw);
  assert.equal(paper.ok, true, paper.errors.join("；"));
  const parsed = paper.paper;
  assert.ok(parsed);
  assert.equal(parsed.questions[0]?.rubric.reviewMode, "essay");
  assert.equal(parsed.questions[0]?.rubric.essayCriteria.length, 1);

  const pages = buildShenlunPages(parsed);
  const practice = pages[3]?.blocks[0];
  assert.ok(practice && isBlockOfType(practice, "shenlun-practice"));
  assert.equal(practice.rubric.essayCriteria[0]?.criterionId, "test-e1");
  const review = pages[5]?.blocks[0];
  assert.ok(review && isBlockOfType(review, "shenlun-review"));
  assert.equal(review.questions[0]?.reviewMode, "essay");
  assert.deepEqual(
    review.questions[0]?.essayCriteria.map((item) => item.criterionId),
    ["test-e1"],
  );
  assert.equal(review.questions[0]?.questionHash, practice.questionHash);

  const bad = fixture();
  const badQuestion = (bad.questions as Array<Record<string, unknown>>)[0];
  const badRubric = badQuestion?.rubric as Record<string, unknown>;
  badRubric.reviewMode = "essay";
  badRubric.essayCriteria = [
    {
      criterionId: "test-e1",
      label: "TEST 维度",
      description: "TEST 描述",
      prompts: ["TEST 自检"],
      referenceIds: ["test-q1-r9"],
    },
  ];
  const badResult = parseShenlunPaper(bad);
  assert.equal(badResult.ok, false);
  assert.ok(
    badResult.errors.some((error) =>
      error.includes("essayCriteria[0].referenceIds"),
    ),
    badResult.errors.join("；"),
  );
});

test("quote 不连续时错误路径精确到 evidence.quote", () => {
  const raw = fixture();
  const questions = raw.questions as Array<Record<string, unknown>>;
  const rubric = questions[0]?.rubric as Record<string, unknown>;
  const points = rubric.points as Array<Record<string, unknown>>;
  const evidence = points[0]?.materialEvidence as Array<Record<string, unknown>>;
  if (evidence[0]) evidence[0].quote = "不存在的句子";
  const result = parseShenlunPaper(raw);
  assert.equal(result.ok, false);
  assert.ok(
    result.errors.some((error) =>
      error.includes(
        "questions[0].rubric.points[0].materialEvidence[0].quote",
      ),
    ),
    result.errors.join("；"),
  );
});

test("重复 quote 必须填 occurrence，且 occurrence 在范围内", () => {
  const text = "关键句关键句";
  assert.deepEqual(findShenlunQuoteMatches(text, "关键句"), [0, 3]);
  assert.equal(resolveShenlunQuote(text, "关键句", null).ok, false);
  assert.equal(resolveShenlunQuote(text, "关键句", 2).ok, true);
  assert.equal(resolveShenlunQuote(text, "关键句", 3).ok, false);

  const raw = fixture();
  const materials = raw.materials as Array<Record<string, unknown>>;
  const paragraphs = materials[0]?.paragraphs as Array<Record<string, unknown>>;
  if (paragraphs[0]) paragraphs[0].text = text;
  const result = parseShenlunPaper(raw);
  assert.equal(result.ok, false);
  assert.ok(
    result.errors.some((error) => error.includes("occurrence")),
    result.errors.join("；"),
  );
});

test("每题少于两份答案、reviewed=false、无效 referenceId 都会被拒绝", () => {
  const oneRef = fixture();
  const q1 = (oneRef.questions as Array<Record<string, unknown>>)[0];
  if (q1) q1.references = (q1.references as unknown[]).slice(0, 1);
  assert.ok(
    parseShenlunPaper(oneRef).errors.some((error) =>
      error.includes("references"),
    ),
  );

  const notReviewed = fixture();
  const q2 = (notReviewed.questions as Array<Record<string, unknown>>)[0];
  const refs = q2?.references as Array<Record<string, unknown>>;
  if (refs[0]) refs[0].reviewed = false;
  assert.ok(
    parseShenlunPaper(notReviewed).errors.some((error) =>
      error.includes("reviewed"),
    ),
  );

  const badReference = fixture();
  const q3 = (badReference.questions as Array<Record<string, unknown>>)[0];
  const rubric = q3?.rubric as Record<string, unknown>;
  const points = rubric.points as Array<Record<string, unknown>>;
  if (points[0]) points[0].referenceIds = ["test-q1-r9"];
  assert.ok(
    parseShenlunPaper(badReference).errors.some((error) =>
      error.includes("referenceIds"),
    ),
  );
});

test("材料引用、序号连续、同源组字段都会被校验", () => {
  const badMaterial = fixture();
  const q1 = (badMaterial.questions as Array<Record<string, unknown>>)[0];
  if (q1) q1.materialIds = ["test-m9"];
  assert.ok(
    parseShenlunPaper(badMaterial).errors.some((error) =>
      error.includes("materialIds"),
    ),
  );

  const badOrdinal = fixture();
  const materials = badOrdinal.materials as Array<Record<string, unknown>>;
  if (materials[0]) materials[0].ordinal = 2;
  assert.ok(
    parseShenlunPaper(badOrdinal).errors.some((error) =>
      error.includes("ordinal"),
    ),
  );

  const badGroup = fixture();
  const q2 = (badGroup.questions as Array<Record<string, unknown>>)[0];
  const refs = q2?.references as Array<Record<string, unknown>>;
  if (refs[0]) refs[0].referenceGroup = null;
  assert.ok(
    parseShenlunPaper(badGroup).errors.some((error) =>
      error.includes("referenceGroup"),
    ),
  );
});

test("questionHash 对键顺序稳定，内容变化会改变", () => {
  const paper = parseFixture();
  const question = paper.questions[0];
  assert.ok(question);
  const hash = computeShenlunQuestionHash(question);

  const reversed = Object.fromEntries(
    Object.entries(question).reverse(),
  ) as unknown as ShenlunPaper["questions"][number];
  assert.equal(computeShenlunQuestionHash(reversed), hash);

  assert.notEqual(
    computeShenlunQuestionHash({ ...question, prompt: "TEST 新题干" }),
    hash,
  );
  const changedAnswer = {
    ...question,
    references: question.references.map((reference, index) =>
      index === 0 ? { ...reference, answerText: "TEST 新答案" } : reference,
    ),
  };
  assert.notEqual(computeShenlunQuestionHash(changedAnswer), hash);
});

test("占位扫描只扫正文，不误伤 TEST-* id", () => {
  const paper = parseFixture();
  assert.deepEqual(findShenlunPlaceholders(paper), []);

  const withTodo = {
    ...paper,
    materials: paper.materials.map((material) => ({
      ...material,
      paragraphs: material.paragraphs.map((paragraph) => ({
        ...paragraph,
        text: `${paragraph.text} TODO`,
      })),
    })),
  };
  assert.deepEqual(findShenlunPlaceholders(withTodo), [
    "materials[0].paragraphs[0].text",
  ]);
});
