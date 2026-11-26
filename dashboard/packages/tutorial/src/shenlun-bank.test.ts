import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  SHENLUN_BANK_PROVINCE_META,
  buildShenlunBankManifest,
  buildShenlunBankPaper,
  buildShenlunBankQuestion,
  computeShenlunBankQuestionHash,
  expectedQuestionIds,
  parseShenlunBankPaperSource,
  parseShenlunBankQuestionSource,
  sliceShenlunBankManifest,
  validateShenlunBankEntries,
  type ShenlunBankPaperSource,
  type ShenlunBankProvince,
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
    province: "jiangsu-a",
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
    province: null,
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

function cloneEntry(
  entry: ShenlunBankQuestion,
  paperId: string,
  province: ShenlunBankProvince,
  ordinal: number,
): ShenlunBankQuestion {
  return {
    ...entry,
    paperId,
    province,
    examType: SHENLUN_BANK_PROVINCE_META[province].examType,
    paperCategory: SHENLUN_BANK_PROVINCE_META[province].paperCategory,
    questionKey: `${paperId}/q${ordinal}`,
    question: {
      ...entry.question,
      questionId: `q${ordinal}`,
      ordinal,
    },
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
    province: "jiangsu-a",
    materials: [],
    questionIds: ["q10"],
    rightsNote: "r",
  });
  assert.equal(badId.ok, false);
  assert.match(badId.errors.join("\n"), /非法题号：q10/u);

  const duplicate = parseShenlunBankPaperSource({
    schemaVersion: 1,
    paperId: "p",
    year: 2025,
    title: "t",
    province: "jiangsu-a",
    materials: [],
    questionIds: ["q1", "q1"],
    rightsNote: "r",
  });
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.errors.join("\n"), /重复题号：q1/u);
});

test("parseShenlunBankPaperSource：province 必填且必须是登记省份", () => {
  const { paperSource } = fixture();
  const base = {
    schemaVersion: 1,
    paperId: paperSource.paperId,
    year: paperSource.year,
    title: paperSource.title,
    materials: paperSource.materials,
    questionIds: paperSource.questionIds,
    rightsNote: paperSource.rightsNote,
  };
  assert.equal(paperSource.province, "jiangsu-a");

  const missing = parseShenlunBankPaperSource(base);
  assert.equal(missing.ok, false);
  assert.match(missing.errors.join("\n"), /province/u);

  const invalid = parseShenlunBankPaperSource({
    ...base,
    province: "guangdong-a",
  });
  assert.equal(invalid.ok, false);
  assert.match(invalid.errors.join("\n"), /province/u);
});

test("expectedQuestionIds：江苏 q1–q4，浙江 q1–q3，广东 q1–q3", () => {
  assert.deepEqual(expectedQuestionIds("jiangsu-a"), ["q1", "q2", "q3", "q4"]);
  assert.deepEqual(expectedQuestionIds("zhejiang-a"), ["q1", "q2", "q3"]);
  assert.deepEqual(expectedQuestionIds("guangdong"), ["q1", "q2", "q3"]);
});

test("parseShenlunBankPaperSource：题号上限放宽到 q9，q10 仍非法", () => {
  const { paperSource } = fixture();
  const base = {
    schemaVersion: 1,
    paperId: paperSource.paperId,
    year: paperSource.year,
    title: paperSource.title,
    province: paperSource.province,
    materials: paperSource.materials,
    rightsNote: paperSource.rightsNote,
  };
  const q9 = parseShenlunBankPaperSource({ ...base, questionIds: ["q9"] });
  assert.equal(q9.ok, true, q9.errors.join("；"));
  assert.deepEqual(q9.paper?.questionIds, ["q9"]);

  const q10 = parseShenlunBankPaperSource({ ...base, questionIds: ["q10"] });
  assert.equal(q10.ok, false);
  assert.match(q10.errors.join("\n"), /非法题号：q10/u);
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

test("buildShenlunBankQuestion：题源 province 与卷不一致直接失败", () => {
  const { paperSource, question } = fixture();
  const source = questionSource(question);
  source.province = "zhejiang-a";
  const built = buildShenlunBankQuestion(source, paperSource);
  assert.equal(built.ok, false);
  assert.match(built.errors.join("\n"), /province/u);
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

test("buildShenlunBankPaper：浙江 3 题齐全即完整，江苏仍按 4 题判定", () => {
  const { paperSource, question } = fixture();
  const built = buildShenlunBankQuestion(questionSource(question), paperSource);
  assert.ok(built.entry);
  const entry = built.entry;

  const jiangsu = buildShenlunBankPaper(paperSource, [entry]);
  assert.equal(jiangsu.complete, false);
  assert.deepEqual(jiangsu.missingQuestionIds, ["q2", "q3", "q4"]);

  const zhejiangSource: ShenlunBankPaperSource = {
    schemaVersion: 1,
    paperId: "zhejiang-a-2026",
    year: 2026,
    title: "TEST 浙江卷",
    province: "zhejiang-a",
    materials: paperSource.materials,
    questionIds: ["q1", "q2", "q3"],
    rightsNote: paperSource.rightsNote,
  };
  const zhejiangEntries = [1, 2, 3].map((ordinal) =>
    cloneEntry(entry, "zhejiang-a-2026", "zhejiang-a", ordinal),
  );
  const zhejiang = buildShenlunBankPaper(zhejiangSource, zhejiangEntries);
  assert.equal(zhejiang.complete, true);
  assert.deepEqual(zhejiang.missingQuestionIds, []);
  assert.equal(zhejiang.province, "zhejiang-a");
  assert.deepEqual(zhejiang.questionKeys, [
    "zhejiang-a-2026/q1",
    "zhejiang-a-2026/q2",
    "zhejiang-a-2026/q3",
  ]);
});

test("manifest byProvince 与 slice：两省不混算，切片不回写原 manifest", () => {
  const { paperSource, question } = fixture();
  const built = buildShenlunBankQuestion(questionSource(question), paperSource);
  assert.ok(built.entry);
  const entry = built.entry;
  const jiangsuPaper = buildShenlunBankPaper(paperSource, [entry]);

  const zhejiangSource: ShenlunBankPaperSource = {
    schemaVersion: 1,
    paperId: "zhejiang-a-2026",
    year: 2026,
    title: "TEST 浙江卷",
    province: "zhejiang-a",
    materials: paperSource.materials,
    questionIds: ["q1", "q2", "q3"],
    rightsNote: paperSource.rightsNote,
  };
  const zhejiangEntries = [1, 2, 3].map((ordinal) =>
    cloneEntry(entry, "zhejiang-a-2026", "zhejiang-a", ordinal),
  );
  const zhejiangPaper = buildShenlunBankPaper(zhejiangSource, zhejiangEntries);

  const manifest = buildShenlunBankManifest(
    [entry, ...zhejiangEntries],
    [jiangsuPaper, zhejiangPaper],
    { builtAt: "2026-11-12T00:00:00.000Z", sourceHash: "test" },
  );

  const jiangsuCounts = manifest.counts.byProvince["jiangsu-a"];
  const zhejiangCounts = manifest.counts.byProvince["zhejiang-a"];
  assert.equal(jiangsuCounts.papers, 1);
  assert.equal(jiangsuCounts.questions, 1);
  assert.equal(jiangsuCounts.completePapers, 0);
  assert.equal(jiangsuCounts.partialPapers, 1);
  assert.equal(zhejiangCounts.papers, 1);
  assert.equal(zhejiangCounts.questions, 3);
  assert.equal(zhejiangCounts.completePapers, 1);
  assert.equal(zhejiangCounts.partialPapers, 0);
  assert.equal(manifest.counts.questions, 4);
  assert.equal(manifest.counts.evidence.total, 8);
  for (const key of ["papers", "questions", "completePapers", "partialPapers"] as const) {
    assert.equal(
      manifest.counts[key],
      jiangsuCounts[key] + zhejiangCounts[key],
      `${key} 合计应等于两省之和`,
    );
  }

  const snapshot = JSON.stringify(manifest);
  const zhejiangSlice = sliceShenlunBankManifest(manifest, "zhejiang-a");
  assert.equal(JSON.stringify(manifest), snapshot, "切片不应修改原 manifest");
  assert.deepEqual(
    zhejiangSlice.papers.map((paper) => paper.paperId),
    ["zhejiang-a-2026"],
  );
  assert.deepEqual(
    zhejiangSlice.questions.map((entry) => entry.questionKey),
    ["zhejiang-a-2026/q1", "zhejiang-a-2026/q2", "zhejiang-a-2026/q3"],
  );
  assert.equal(zhejiangSlice.counts.papers, 1);
  assert.equal(zhejiangSlice.counts.questions, 3);
  assert.equal(zhejiangSlice.counts.completePapers, 1);
  assert.equal(zhejiangSlice.counts.partialPapers, 0);
  assert.deepEqual(zhejiangSlice.counts.byProvince, manifest.counts.byProvince);
  assert.equal(
    zhejiangSlice.counts.byProvince["jiangsu-a"].questions,
    1,
    "另一省应保留原快照，不能被清零",
  );

  const jiangsuSlice = sliceShenlunBankManifest(manifest, "jiangsu-a");
  assert.deepEqual(jiangsuSlice.counts, {
    ...jiangsuCounts,
    byProvince: manifest.counts.byProvince,
  });
  assert.deepEqual(
    jiangsuSlice.questions.map((entry) => entry.questionKey),
    ["test-bank-2025/q1"],
  );
});

test("buildShenlunBankPaper 与 sliceShenlunBankManifest：广东 3 题完整，两类卷别归并广东", () => {
  const { paperSource, question } = fixture();
  const built = buildShenlunBankQuestion(questionSource(question), paperSource);
  assert.ok(built.entry);
  const entry = built.entry;

  const gdSource: ShenlunBankPaperSource = {
    schemaVersion: 1,
    paperId: "guangdong-shishi-2026",
    year: 2026,
    title: "TEST 广东卷",
    province: "guangdong",
    materials: paperSource.materials,
    questionIds: ["q1", "q2", "q3"],
    rightsNote: paperSource.rightsNote,
  };
  const gdEntries = [1, 2, 3].map((ordinal) =>
    cloneEntry(entry, "guangdong-shishi-2026", "guangdong", ordinal),
  );
  const gdPaper = buildShenlunBankPaper(gdSource, gdEntries);
  assert.equal(gdPaper.complete, true);
  assert.deepEqual(gdPaper.missingQuestionIds, []);
  assert.equal(gdPaper.province, "guangdong");
  assert.equal(gdEntries[0]?.examType, "广东省考");
  assert.equal(gdEntries[0]?.paperCategory, "省市/县镇");

  const manifest = buildShenlunBankManifest(gdEntries, [gdPaper], {
    builtAt: "2026-11-27T00:00:00.000Z",
    sourceHash: "test-gd",
  });
  assert.equal(manifest.counts.byProvince.guangdong.papers, 1);
  assert.equal(manifest.counts.byProvince.guangdong.questions, 3);
  assert.equal(manifest.counts.byProvince.guangdong.completePapers, 1);

  const gdSlice = sliceShenlunBankManifest(manifest, "guangdong");
  assert.equal(gdSlice.counts.questions, 3);
  assert.deepEqual(
    gdSlice.questions.map((q) => q.questionKey),
    [
      "guangdong-shishi-2026/q1",
      "guangdong-shishi-2026/q2",
      "guangdong-shishi-2026/q3",
    ],
  );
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
      province: "jiangsu-a",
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
          province: null,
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
