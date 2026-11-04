import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  buildShenlunBankManifest,
  buildShenlunBankPaper,
  buildShenlunBankQuestion,
  computeShenlunBankQuestionHash,
  parseShenlunBankPaperSource,
  parseShenlunBankQuestionSource,
  validateShenlunBankEntries,
  type ShenlunBankPaperSource,
  type ShenlunBankQuestion,
  type ShenlunBankQuestionSource,
} from "./shenlun-bank.ts";
import {
  computeShenlunQuestionHash,
  parseShenlunPaper,
  type ShenlunQuestion,
} from "./shenlun-build.ts";

const PAPER_JSON = new URL("./shenlun-bank/source/paper.json", import.meta.url);

function rawPaper(): Record<string, unknown> {
  return {
    schemaVersion: 1,
    paperId: "test-bank-2025",
    title: "TEST 题库卷",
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
        materialId: "m1",
        ordinal: 1,
        label: "给定资料 1",
        title: null,
        paragraphs: [
          { paragraphId: "m1-p1", text: "第一段材料，关键句是甲。" },
          { paragraphId: "m1-p2", text: "第二段材料，关键句是乙。" },
        ],
      },
      {
        materialId: "m2",
        ordinal: 2,
        label: "给定资料 2",
        title: null,
        paragraphs: [{ paragraphId: "m2-p1", text: "第三段材料，关键句是丙。" }],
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
        wordLimit: { min: null, max: 250, label: "不超过250字" },
        maxScore: 20,
        materialIds: ["m1"],
        references: [
          {
            referenceId: "q1-r1",
            organization: "TEST 机构 A",
            answerText: "答案 A",
            sourceName: "TEST",
            sourceUrl: null,
            sourceKind: "institution",
            independence: "independent",
            referenceGroup: null,
            reviewed: true,
            notes: null,
          },
          {
            referenceId: "q1-r2",
            organization: "TEST 老师 B",
            answerText: "答案 B",
            sourceName: "TEST",
            sourceUrl: null,
            sourceKind: "teacher",
            independence: "same-source",
            referenceGroup: "fenbi",
            reviewed: true,
            notes: null,
          },
        ],
        rubric: {
          rubricVersion: "test-1",
          reviewMode: "coverage",
          points: [
            {
              pointId: "q1-p1",
              label: "要点甲",
              materialEvidence: [
                {
                  materialId: "m1",
                  paragraphId: "m1-p1",
                  quote: "关键句是甲",
                  occurrence: null,
                },
              ],
              referenceIds: ["q1-r1"],
              note: null,
            },
            {
              pointId: "q1-p2",
              label: "要点丙（证据落在关联材料之外）",
              materialEvidence: [
                {
                  materialId: "m2",
                  paragraphId: "m2-p1",
                  quote: "关键句是丙",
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

interface Fixture {
  paperSource: ShenlunBankPaperSource;
  question: ShenlunQuestion;
}

function fixture(): Fixture {
  const raw = rawPaper();
  const parsedPaper = parseShenlunPaper(raw);
  assert.equal(parsedPaper.ok, true, parsedPaper.errors.join("；"));
  assert.ok(parsedPaper.paper);
  const paperResult = parseShenlunBankPaperSource({
    schemaVersion: 1,
    paperId: parsedPaper.paper.paperId,
    year: parsedPaper.paper.year,
    title: parsedPaper.paper.title,
    materials: parsedPaper.paper.materials,
    questionIds: parsedPaper.paper.questions.map((question) => question.questionId),
    rightsNote: parsedPaper.paper.rightsNote,
  });
  assert.equal(paperResult.ok, true, paperResult.errors.join("；"));
  assert.ok(paperResult.paper);
  const question = parsedPaper.paper.questions[0];
  assert.ok(question);
  return { paperSource: paperResult.paper, question };
}

function questionSource(question: ShenlunQuestion): ShenlunBankQuestionSource {
  return {
    schemaVersion: 1,
    paperId: "test-bank-2025",
    year: 2025,
    questionKey: "test-bank-2025/q1",
    question,
    answerNote: "TEST 解析",
    source: {
      volume: "01_TEST",
      sourceQuestionLabel: "第一题",
      answerOrigin: "fenbi",
      answerOriginNote: null,
    },
    rightsNote: "TEST 权利说明",
  };
}

test("parseShenlunBankPaperSource：接受合法卷，拒绝非法题号", () => {
  const { paperSource } = fixture();
  assert.equal(paperSource.questionIds.join(","), "q1");

  const badId = parseShenlunBankPaperSource({
    schemaVersion: 1,
    paperId: "p",
    year: 2025,
    title: "t",
    materials: [],
    questionIds: ["q5"],
    rightsNote: "r",
  });
  assert.equal(badId.ok, false);
  assert.match(badId.errors.join("\n"), /非法题号：q5/u);

  const duplicate = parseShenlunBankPaperSource({
    schemaVersion: 1,
    paperId: "p",
    year: 2025,
    title: "t",
    materials: [],
    questionIds: ["q1", "q1"],
    rightsNote: "r",
  });
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.errors.join("\n"), /重复题号：q1/u);
});

test("buildShenlunBankQuestion：材料快照按 materialIds，证据可用卷内其他材料", () => {
  const { paperSource, question } = fixture();
  const built = buildShenlunBankQuestion(questionSource(question), paperSource);
  assert.equal(built.ok, true, built.errors.join("；"));
  assert.ok(built.entry);
  assert.deepEqual(
    built.entry.materials.map((material) => material.materialId),
    ["m1"],
  );
  assert.equal(built.evidenceTotal, 2);
  assert.equal(built.evidenceHits, 2);
  assert.equal(
    computeShenlunBankQuestionHash(built.entry),
    computeShenlunQuestionHash(question),
  );
});

test("buildShenlunBankQuestion：questionKey 不符直接失败", () => {
  const { paperSource, question } = fixture();
  const source = questionSource(question);
  source.questionKey = "test-bank-2025/q2";
  const built = buildShenlunBankQuestion(source, paperSource);
  assert.equal(built.ok, false);
  assert.match(built.errors.join("\n"), /questionKey/u);
});

test("buildShenlunBankQuestion：quote 未命中直接失败，不静默删除", () => {
  const { paperSource, question } = fixture();
  const broken: ShenlunQuestion = JSON.parse(JSON.stringify(question));
  broken.rubric.points[0]!.materialEvidence[0]!.quote = "材料里没有这句话";
  const built = buildShenlunBankQuestion(questionSource(broken), paperSource);
  assert.equal(built.ok, false);
  assert.match(built.errors.join("\n"), /quote 不在该段落连续原文中/u);
});

test("buildShenlunBankQuestion：占位内容与缺失分值被拒绝", () => {
  const { paperSource, question } = fixture();
  const todo: ShenlunQuestion = JSON.parse(JSON.stringify(question));
  todo.prompt = "TEST 题干 TODO";
  const todoBuilt = buildShenlunBankQuestion(questionSource(todo), paperSource);
  assert.equal(todoBuilt.ok, false);
  assert.match(todoBuilt.errors.join("\n"), /占位内容/u);

  const noScore: ShenlunQuestion = JSON.parse(JSON.stringify(question));
  noScore.maxScore = null;
  const scoreBuilt = buildShenlunBankQuestion(
    questionSource(noScore),
    paperSource,
  );
  assert.equal(scoreBuilt.ok, false);
  assert.match(scoreBuilt.errors.join("\n"), /正分值/u);
});

test("parseShenlunBankQuestionSource：public-analysis 必须写明来源", () => {
  const { question } = fixture();
  const source = questionSource(question);
  source.source.answerOrigin = "public-analysis";
  source.source.answerOriginNote = null;
  const parsed = parseShenlunBankQuestionSource(source);
  assert.equal(parsed.ok, false);
  assert.match(parsed.errors.join("\n"), /网络公开解析/u);
});

test("buildShenlunBankManifest：缺题如实标注，不补造", () => {
  const { paperSource, question } = fixture();
  const built = buildShenlunBankQuestion(questionSource(question), paperSource);
  assert.ok(built.entry);
  const paper = buildShenlunBankPaper(paperSource, [built.entry]);
  assert.equal(paper.complete, false);
  assert.deepEqual(paper.missingQuestionIds, ["q2", "q3", "q4"]);
  assert.deepEqual(paper.questionKeys, ["test-bank-2025/q1"]);

  const manifest = buildShenlunBankManifest([built.entry], [paper], {
    builtAt: "2026-11-05T00:00:00.000Z",
    sourceHash: "test",
  });
  assert.equal(manifest.counts.papers, 1);
  assert.equal(manifest.counts.questions, 1);
  assert.equal(manifest.counts.completePapers, 0);
  assert.equal(manifest.counts.partialPapers, 1);
  assert.equal(manifest.counts.byQuestionType["归纳概括"], 1);
  assert.equal(manifest.counts.byQuestionType["综合分析"], 0);
  assert.equal(manifest.questions[0]?.questionHash, computeShenlunQuestionHash(question));
});

test("validateShenlunBankEntries：同卷 referenceId/pointId 重复被抓出", () => {
  const { paperSource, question } = fixture();
  const built = buildShenlunBankQuestion(questionSource(question), paperSource);
  assert.ok(built.entry);
  const duplicate: ShenlunBankQuestion = JSON.parse(
    JSON.stringify(built.entry),
  );
  duplicate.questionKey = "test-bank-2025/q2";
  duplicate.question.questionId = "q2";
  duplicate.question.ordinal = 2;
  const errors = validateShenlunBankEntries([built.entry, duplicate]);
  assert.match(errors.join("\n"), /referenceId 重复/u);
  assert.match(errors.join("\n"), /pointId 重复/u);
});

test(
  "2025 往返保真：paper.json → bank → questionHash 逐题相等",
  { skip: existsSync(PAPER_JSON) ? false : "本机没有 shenlun-bank/source/paper.json" },
  () => {
    const parsed = parseShenlunPaper(
      JSON.parse(readFileSync(PAPER_JSON, "utf8")),
    );
    assert.equal(parsed.ok, true, parsed.errors.join("；"));
    assert.ok(parsed.paper);
    const paperSource: ShenlunBankPaperSource = {
      schemaVersion: 1,
      paperId: parsed.paper.paperId,
      year: parsed.paper.year,
      title: parsed.paper.title,
      materials: parsed.paper.materials,
      questionIds: parsed.paper.questions.map(
        (question) => question.questionId,
      ),
      rightsNote: parsed.paper.rightsNote,
    };
    assert.equal(parsed.paper.questions.length, 4);
    for (const question of parsed.paper.questions) {
      const built = buildShenlunBankQuestion(
        {
          schemaVersion: 1,
          paperId: paperSource.paperId,
          year: paperSource.year,
          questionKey: `${paperSource.paperId}/${question.questionId}`,
          question,
          answerNote: null,
          source: {
            volume: "01_归纳概括题",
            sourceQuestionLabel: "第一题",
            answerOrigin: "fenbi",
            answerOriginNote: null,
          },
          rightsNote: paperSource.rightsNote,
        },
        paperSource,
      );
      assert.equal(built.ok, true, built.errors.join("；"));
      assert.ok(built.entry);
      assert.equal(
        computeShenlunBankQuestionHash(built.entry),
        computeShenlunQuestionHash(question),
        `${question.questionId} hash 不等`,
      );
      assert.equal(
        JSON.stringify(built.entry.question),
        JSON.stringify(question),
        `${question.questionId} 深度不等`,
      );
    }
  },
);
