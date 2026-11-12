import test from "node:test";
import assert from "node:assert/strict";
import type {
  ShenlunBankManifest,
  ShenlunBankManifestPaper,
  ShenlunBankManifestQuestion,
  ShenlunBankProvince,
} from "@kg/tutorial";
import {
  DEFAULT_SHENLUN_PROVINCE,
  buildProvinceHref,
  buildProvinceSwitchHref,
  buildShenlunProvinceOptions,
  completePaperIdsOf,
  readShenlunProvince,
  shenlunProvinceDefaultPaperId,
  sliceManifestForProvince,
} from "./shenlun-province.ts";

function question(
  province: ShenlunBankProvince,
  paperId: string,
  questionId: string,
  questionType: ShenlunBankManifestQuestion["questionType"],
  year = 2025,
): ShenlunBankManifestQuestion {
  return {
    questionKey: `${paperId}/${questionId}`,
    paperId,
    province,
    year,
    questionType,
    ordinal: Number(questionId.slice(1)),
    title: `${paperId} ${questionId}`,
    questionHash: `hash-${paperId}-${questionId}`,
    rubricVersion: "test-1",
    pointIds: [`${questionId}-p1`],
    criterionIds: [],
    referenceCount: 1,
    materialIds: ["m1"],
    maxScore: 20,
    wordLimitLabel: "不超过250字",
    promptChars: 10,
    answerChars: 10,
    answerNoteChars: 0,
    evidenceCount: 0,
  };
}

function paper(
  province: ShenlunBankProvince,
  paperId: string,
  year: number,
  questionIds: string[],
  complete: boolean,
): ShenlunBankManifestPaper {
  return {
    paperId,
    province,
    year,
    title: `${year} 年卷`,
    complete,
    missingQuestionIds: complete ? [] : ["q3"],
    questionKeys: questionIds.map((id) => `${paperId}/${id}`),
    materialCount: 1,
  };
}

function manifest(): ShenlunBankManifest {
  const questions = [
    question("jiangsu-a", "js-2026", "q1", "归纳概括", 2026),
    question("jiangsu-a", "js-2022", "q1", "提出对策", 2022),
    question("zhejiang-a", "zj-2026", "q1", "公文写作", 2026),
    question("zhejiang-a", "zj-2026", "q2", "综合写作", 2026),
    question("zhejiang-a", "zj-2024", "q1", "综合分析", 2024),
  ];
  const papers = [
    paper("jiangsu-a", "js-2026", 2026, ["q1"], true),
    paper("jiangsu-a", "js-2022", 2022, ["q1"], false),
    paper("zhejiang-a", "zj-2026", 2026, ["q1", "q2"], true),
    paper("zhejiang-a", "zj-2024", 2024, ["q1"], true),
  ];
  const counts = (province: ShenlunBankProvince) => {
    const pq = questions.filter((item) => item.province === province);
    const pp = papers.filter((item) => item.province === province);
    const complete = pp.filter((item) => item.complete).length;
    return {
      papers: pp.length,
      questions: pq.length,
      completePapers: complete,
      partialPapers: pp.length - complete,
      byQuestionType: {},
      byYear: {},
      evidence: { total: 0, hits: 0, rate: 0 },
    };
  };
  return {
    schemaVersion: 1,
    builtAt: "2026-11-12T00:00:00.000Z",
    sourceHash: "test",
    counts: {
      ...counts("jiangsu-a"),
      byProvince: {
        "jiangsu-a": counts("jiangsu-a"),
        "zhejiang-a": counts("zhejiang-a"),
      },
    },
    papers,
    questions,
  };
}

test("province 解析：默认/合法/非法/数组一律按约定回退", () => {
  assert.equal(DEFAULT_SHENLUN_PROVINCE, "jiangsu-a");
  assert.equal(readShenlunProvince(undefined), "jiangsu-a");
  assert.equal(readShenlunProvince(null), "jiangsu-a");
  assert.equal(readShenlunProvince(""), "jiangsu-a");
  assert.equal(readShenlunProvince("jiangsu-a"), "jiangsu-a");
  assert.equal(readShenlunProvince("zhejiang-a"), "zhejiang-a");
  assert.equal(readShenlunProvince("beijing-a"), "jiangsu-a");
  assert.equal(readShenlunProvince(["zhejiang-a"]), "jiangsu-a");
  assert.equal(
    readShenlunProvince(["zhejiang-a", "jiangsu-a"]),
    "jiangsu-a",
    "重复/数组参数不得猜顺序，统一回退江苏",
  );
});

test("buildProvinceHref：江苏省略 province，浙江显式带上并保留筛选", () => {
  assert.equal(buildProvinceHref("/shenlun/bank", "jiangsu-a"), "/shenlun/bank");
  assert.equal(
    buildProvinceHref("/shenlun/bank", "jiangsu-a", {
      type: "归纳概括",
      year: 2022,
    }),
    "/shenlun/bank?type=%E5%BD%92%E7%BA%B3%E6%A6%82%E6%8B%AC&year=2022",
  );
  assert.equal(
    buildProvinceHref("/shenlun/bank", "zhejiang-a", {
      type: "公文写作",
      year: 2026,
    }),
    "/shenlun/bank?province=zhejiang-a&type=%E5%85%AC%E6%96%87%E5%86%99%E4%BD%9C&year=2026",
  );
  assert.equal(
    buildProvinceHref("/shenlun/papers", "zhejiang-a"),
    "/shenlun/papers?province=zhejiang-a",
  );
});

test("切省链接：目标省不存在的 year / type 必须丢弃", () => {
  const m = manifest();
  assert.equal(
    buildProvinceSwitchHref(m, "/shenlun/bank", "zhejiang-a", { year: 2022 }),
    "/shenlun/bank?province=zhejiang-a",
    "江苏 2022 切浙江应去掉 year",
  );
  assert.equal(
    buildProvinceSwitchHref(m, "/shenlun/bank", "zhejiang-a", {
      type: "提出对策",
      year: 2026,
    }),
    "/shenlun/bank?province=zhejiang-a&year=2026",
    "浙江没有提出对策，应去掉 type",
  );
  assert.equal(
    buildProvinceSwitchHref(m, "/shenlun/bank", "zhejiang-a", {
      type: "公文写作",
      year: 2024,
    }),
    "/shenlun/bank?province=zhejiang-a&type=%E5%85%AC%E6%96%87%E5%86%99%E4%BD%9C&year=2024",
  );
  assert.equal(
    buildProvinceSwitchHref(m, "/shenlun/bank", "jiangsu-a", { year: 2022 }),
    "/shenlun/bank?year=2022",
    "浙江切回江苏保留江苏存在的 2022",
  );
  assert.equal(
    buildProvinceSwitchHref(m, "/shenlun/bank", "jiangsu-a", { year: 2024 }),
    "/shenlun/bank",
    "江苏没有 2024，切回时应去掉",
  );
});

test("切片统计与完整卷：只读当前省，不混算另一省", () => {
  const m = manifest();
  const jiangsu = sliceManifestForProvince(m, "jiangsu-a");
  assert.deepEqual(
    {
      papers: jiangsu.papers.map((p) => p.paperId),
      questions: jiangsu.questions.map((q) => q.questionKey),
      counts: jiangsu.counts,
    },
    {
      papers: ["js-2026", "js-2022"],
      questions: ["js-2026/q1", "js-2022/q1"],
      counts: {
        papers: 2,
        questions: 2,
        completePapers: 1,
        partialPapers: 1,
        byQuestionType: {
          归纳概括: 1,
          综合分析: 0,
          提出对策: 1,
          公文写作: 0,
          综合写作: 0,
        },
        byYear: { "2026": 1, "2022": 1 },
        evidence: { total: 0, hits: 0, rate: 0 },
        byProvince: m.counts.byProvince,
      },
    },
  );
  assert.deepEqual(completePaperIdsOf(m, "jiangsu-a"), ["js-2026"]);
  assert.deepEqual(completePaperIdsOf(m, "zhejiang-a"), ["zj-2026", "zj-2024"]);
});

test("省份切换选项：标签与真实题量/卷数", () => {
  const options = buildShenlunProvinceOptions(manifest());
  assert.deepEqual(
    options.map((option) => ({
      province: option.province,
      label: option.label,
      questions: option.questions,
      papers: option.papers,
      completePapers: option.completePapers,
    })),
    [
      {
        province: "jiangsu-a",
        label: "江苏 A",
        questions: 2,
        papers: 2,
        completePapers: 1,
      },
      {
        province: "zhejiang-a",
        label: "浙江 A",
        questions: 3,
        papers: 2,
        completePapers: 2,
      },
    ],
  );
  assert.equal(shenlunProvinceDefaultPaperId("jiangsu-a"), "jiangsu-a-2026");
  assert.equal(shenlunProvinceDefaultPaperId("zhejiang-a"), "zhejiang-a-2026");
});

test("切省选项：active 与 href 一次算好，筛选按目标省裁剪", async () => {
  const { buildShenlunProvinceSwitchOptions } = await import(
    "./shenlun-province.ts"
  );
  const options = buildShenlunProvinceSwitchOptions(
    manifest(),
    "jiangsu-a",
    "/shenlun/bank",
    { type: "提出对策", year: 2022 },
  );
  assert.deepEqual(
    options.map((option) => ({
      province: option.province,
      active: option.active,
      href: option.href,
    })),
    [
      {
        province: "jiangsu-a",
        active: true,
        href: "/shenlun/bank?type=%E6%8F%90%E5%87%BA%E5%AF%B9%E7%AD%96&year=2022",
      },
      {
        province: "zhejiang-a",
        active: false,
        href: "/shenlun/bank?province=zhejiang-a",
      },
    ],
  );
});
