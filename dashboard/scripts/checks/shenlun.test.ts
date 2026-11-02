import test from "node:test";
import assert from "node:assert/strict";
import {
  buildShenlunPages,
  type ShenlunPaper,
} from "../../packages/tutorial/src/shenlun-build.ts";
import { isBlockOfType } from "../../packages/tutorial/src/raw-types.ts";
import {
  collectShenlunIdNamespaces,
  collectShenlunReferenceProblems,
} from "./shenlun.ts";

/**
 * SLN-03 命名空间回归（M19.2）
 *
 * 真实冲突：资料 2 的 paragraphId `m2-p1` 与方法导入页 id `m2-p1` 同名。
 * 这里是自包含 fixture，不依赖 content/shenlun 是否已构建。
 */
function fixture(): ShenlunPaper {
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
        materialId: "m2",
        ordinal: 1,
        label: "给定资料 1",
        title: null,
        paragraphs: [
          {
            paragraphId: "m2-p1",
            text: "TEST 材料第一段，包含关键句。",
          },
        ],
      },
    ],
    questions: [
      {
        questionId: "q1",
        ordinal: 1,
        questionType: "归纳概括",
        sourceQuestionType: "归纳概括",
        title: "TEST 题",
        prompt: "TEST 题干",
        requirements: ["TEST 要求"],
        wordLimit: null,
        maxScore: 20,
        materialIds: ["m2"],
        references: [
          {
            referenceId: "q1-r1",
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
            referenceId: "q1-r2",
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
          reviewMode: "coverage",
          points: [
            {
              pointId: "q1-p1",
              label: "TEST 评分点",
              materialEvidence: [
                {
                  materialId: "m2",
                  paragraphId: "m2-p1",
                  quote: "关键句",
                  occurrence: null,
                },
              ],
              referenceIds: ["q1-r1"],
              note: null,
            },
          ],
          essayCriteria: [],
        },
      },
    ],
  };
}

test("m2-p1 页 id 与 m2-p1 段落 id 可以共存（分命名空间）", () => {
  const paper = fixture();
  const pages = buildShenlunPages(paper);
  const namespaces = collectShenlunIdNamespaces(paper, pages);

  assert.deepEqual(namespaces.duplicates, []);
  assert.equal(namespaces.contentIds.get("m2-p1"), "paragraph");
  assert.equal(namespaces.pageIds.has("m2-p1"), true);
  assert.equal(namespaces.blockIds.has("m2-p1"), false);
  assert.deepEqual(collectShenlunReferenceProblems(paper, pages), []);
});

test("资料页仍保留 m2-p1 段落，方法页不承载材料/作答块", () => {
  const paper = fixture();
  const pages = buildShenlunPages(paper);

  const materialPage = pages.find((page) => page.id === "c1-p1");
  assert.ok(materialPage);
  const materialBlock = materialPage.blocks.find((block) =>
    isBlockOfType(block, "shenlun-material"),
  );
  assert.ok(materialBlock);
  assert.equal(materialBlock.paragraphs[0]?.paragraphId, "m2-p1");

  const methodPage = pages.find((page) => page.id === "m2-p1");
  assert.ok(methodPage);
  assert.equal(
    methodPage.blocks.some((block) => block.type === "shenlun-material"),
    false,
  );
  assert.equal(
    methodPage.blocks.some((block) => block.type === "shenlun-practice"),
    false,
  );
});

test("真正重复的 page id 仍会失败", () => {
  const paper = fixture();
  const pages = buildShenlunPages(paper);
  const methodPage = pages.find((page) => page.id === "m2-p1");
  assert.ok(methodPage);

  const namespaces = collectShenlunIdNamespaces(paper, [...pages, methodPage]);
  assert.ok(
    namespaces.duplicates.some((item) =>
      item.includes("page 重复 id：m2-p1"),
    ),
    namespaces.duplicates.join("；"),
  );
});

test("内容命名空间内跨类型重复仍会失败", () => {
  const paper = fixture();
  const material = paper.materials[0];
  assert.ok(material);
  const paragraph = material.paragraphs[0];
  assert.ok(paragraph);
  paragraph.paragraphId = "q1";

  const namespaces = collectShenlunIdNamespaces(
    paper,
    buildShenlunPages(paper),
  );
  assert.ok(
    namespaces.duplicates.some((item) => item.includes("重复 id：q1")),
    namespaces.duplicates.join("；"),
  );
});

test("缺失 material / paragraph / page / block 引用仍会失败", () => {
  const missingMaterialPaper = fixture();
  const missingMaterialQuestion = missingMaterialPaper.questions[0];
  assert.ok(missingMaterialQuestion);
  missingMaterialQuestion.materialIds = ["missing-m"];
  assert.ok(
    collectShenlunReferenceProblems(
      missingMaterialPaper,
      buildShenlunPages(missingMaterialPaper),
    ).some((problem) => problem.includes("materialIds → missing-m")),
  );

  const missingParagraphPaper = fixture();
  const missingParagraphQuestion = missingParagraphPaper.questions[0];
  assert.ok(missingParagraphQuestion);
  const missingParagraphPoint = missingParagraphQuestion.rubric.points[0];
  assert.ok(missingParagraphPoint);
  const missingParagraphEvidence = missingParagraphPoint.materialEvidence[0];
  assert.ok(missingParagraphEvidence);
  missingParagraphEvidence.paragraphId = "missing-p";
  assert.ok(
    collectShenlunReferenceProblems(
      missingParagraphPaper,
      buildShenlunPages(missingParagraphPaper),
    ).some((problem) => problem.includes("evidence.paragraphId → missing-p")),
  );

  const missingPagePaper = fixture();
  const missingPagePages = buildShenlunPages(missingPagePaper);
  const missingPageMethod = missingPagePages.find(
    (page) => page.id === "m2-p1",
  );
  assert.ok(missingPageMethod);
  const missingPageBridge = missingPageMethod.blocks[0];
  assert.ok(
    missingPageBridge && isBlockOfType(missingPageBridge, "shenlun-method-bridge"),
  );
  missingPageBridge.practicePageId = "missing-page";
  assert.ok(
    collectShenlunReferenceProblems(missingPagePaper, missingPagePages).some(
      (problem) => problem.includes("practicePageId → missing-page"),
    ),
  );

  const missingBlockPaper = fixture();
  const missingBlockPages = buildShenlunPages(missingBlockPaper);
  const missingBlockMethod = missingBlockPages.find(
    (page) => page.id === "m2-p1",
  );
  assert.ok(missingBlockMethod);
  const missingBlockBridge = missingBlockMethod.blocks[0];
  assert.ok(
    missingBlockBridge &&
      isBlockOfType(missingBlockBridge, "shenlun-method-bridge"),
  );
  missingBlockBridge.sourceBlockIds = ["missing-block"];
  assert.ok(
    collectShenlunReferenceProblems(missingBlockPaper, missingBlockPages).some(
      (problem) => problem.includes("sourceBlockIds → missing-block"),
    ),
  );
});
