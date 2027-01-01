import assert from "node:assert/strict";
import test from "node:test";
import { parseShenlunAiFeedback } from "./shenlun2-ai-parser.ts";

const SMALL_QUESTION = {
  isEssay: false,
  maxScore: 20,
  points: [
    {
      pointId: "q1-p1",
      label: "南京沉浸展陈",
      materialEvidence: [],
      referenceIds: [],
      note: null,
    },
    {
      pointId: "q1-p2",
      label: "西安对诗潮玩",
      materialEvidence: [],
      referenceIds: [],
      note: null,
    },
  ],
  essayCriteria: [],
};

const ESSAY_QUESTION = {
  isEssay: true,
  maxScore: 40,
  points: [],
  essayCriteria: [
    {
      criterionId: "q4-e1",
      label: "审题与立意",
      description: "紧扣题干",
      prompts: [],
      referenceIds: [],
    },
    {
      criterionId: "q4-e2",
      label: "标题与开头",
      description: "点题清晰",
      prompts: [],
      referenceIds: [],
    },
  ],
};

test("parseShenlunAiFeedback parses tagged shenlun-grading-json for small questions", () => {
  const raw = `
## 批改正文
整体不错，但漏了西安对诗。

\`\`\`shenlun-grading-json
{
  "estimatedScore": 14.5,
  "tier": "二类上",
  "summary": "南京已覆盖，西安漏点",
  "topActions": ["补充西安对诗成效", "删去首句空帽"],
  "items": [
    { "itemId": "q1-p1", "status": "covered", "errorCauses": ["material-miss"], "note": "表达准确" },
    { "itemId": "q1-p2", "status": "missed", "errorCauses": ["material-miss", "invalid-cause"], "note": "漏写" },
    { "itemId": "unknown-point", "status": "covered", "errorCauses": [] }
  ]
}
\`\`\`
`;
  const res = parseShenlunAiFeedback({ rawText: raw, question: SMALL_QUESTION });
  assert.equal(res.hasStructured, true);
  assert.equal(res.estimatedScore, 14.5);
  assert.equal(res.tier, "二类上");
  assert.equal(res.topActions.length, 2);
  assert.equal(res.items.length, 2);
  assert.deepEqual(res.items[0]?.errorCauses, []); // covered clears causes
  assert.deepEqual(res.items[1]?.errorCauses, ["material-miss"]);
});

test("parseShenlunAiFeedback normalizes essay statuses and handles plain text fallback", () => {
  const plain = parseShenlunAiFeedback({
    rawText: "立意较好，建议充实分论点二的材料事例。",
    question: ESSAY_QUESTION,
  });
  assert.equal(plain.hasStructured, false);
  assert.ok(plain.parseWarning);
  assert.equal(plain.items.length, 0);

  const essayJson = parseShenlunAiFeedback({
    rawText: `批改完成\n\`\`\`json\n{"estimatedScore": 31, "tier": "一类下", "summary": "立意稳", "topActions": ["深化论证"], "items": [{"itemId": "审题与立意", "status": "strong"}, {"itemId": "q4-e2", "status": "missed", "errorCauses": ["audit-drift"]}]}\n\`\`\``,
    question: ESSAY_QUESTION,
  });
  assert.equal(essayJson.hasStructured, true);
  assert.equal(essayJson.items.length, 2);
  assert.equal(essayJson.items[0]?.itemId, "q4-e1");
  assert.equal(essayJson.items[0]?.status, "strong");
  assert.equal(essayJson.items[1]?.status, "needs-work");

  const adequateWithCause = parseShenlunAiFeedback({
    rawText: `\`\`\`shenlun-grading-json\n{"estimatedScore": 30, "tier": "二类上", "summary": "论证偏薄", "topActions": ["充实机理"], "items": [{"itemId": "q4-e1", "status": "adequate", "errorCauses": ["hollow-argument"]}]}\n\`\`\``,
    question: ESSAY_QUESTION,
  });
  assert.deepEqual(adequateWithCause.items[0]?.errorCauses, ["hollow-argument"]);
  assert.match(adequateWithCause.parseWarning ?? "", /仅覆盖 1\/2 项/);
});

test("parseShenlunAiFeedback supports points alias, Chinese status labels, and numeric ordinal fallback", () => {
  const raw = `
\`\`\`shenlun-grading-json
{
  "tier": "三类文",
  "summary": "标题切题但字数不足",
  "points": [
    { "id": "01", "name": "审题与立意", "status": "待改进", "comment": "未回应辩证关系" },
    { "id": "02", "label": "标题与开头", "verdict": "基本达成", "comment": "开头偏薄" }
  ]
}
\`\`\`
`;
  const res = parseShenlunAiFeedback({ rawText: raw, question: ESSAY_QUESTION });
  assert.equal(res.hasStructured, true);
  assert.equal(res.parseWarning, null);
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0]?.itemId, "q4-e1");
  assert.equal(res.items[0]?.status, "needs-work");
  assert.equal(res.items[0]?.note, "未回应辩证关系");
  assert.equal(res.items[1]?.itemId, "q4-e2");
  assert.equal(res.items[1]?.status, "adequate");
});

test("parseShenlunAiFeedback supports 1-based numeric index with hit/miss/partial_hit statuses", () => {
  const fivePointQuestion = {
    isEssay: false,
    maxScore: 20,
    points: [
      { pointId: "q1-p1", label: "优化顶层设计", materialEvidence: [], referenceIds: [], note: null },
      { pointId: "q1-p2", label: "推动数字赋能", materialEvidence: [], referenceIds: [], note: null },
      { pointId: "q1-p3", label: "拓展多元融资", materialEvidence: [], referenceIds: [], note: null },
      { pointId: "q1-p4", label: "强化人才引育", materialEvidence: [], referenceIds: [], note: null },
      { pointId: "q1-p5", label: "健全督导考核", materialEvidence: [], referenceIds: [], note: null },
    ],
    essayCriteria: [],
  };

  const raw = `
\`\`\`json
{
  "score": "15.5分",
  "tier": "二类上",
  "summary": "主体覆盖较好，缺少考核保障",
  "points": [
    { "index": 1, "status": "hit", "reason": "准确概括顶层规划" },
    { "index": 2, "status": "hit" },
    { "index": 3, "status": "partial_hit", "comment": "只写了资金未写多元渠道" },
    { "index": 4, "status": "matched" },
    { "index": 5, "status": "miss", "errorCauses": ["material-miss"] }
  ]
}
\`\`\`
`;
  const res = parseShenlunAiFeedback({ rawText: raw, question: fivePointQuestion });
  assert.equal(res.hasStructured, true);
  assert.equal(res.parseWarning, null);
  assert.equal(res.estimatedScore, 15.5);
  assert.equal(res.items.length, 5);
  assert.deepEqual(
    res.items.map((it) => [it.itemId, it.status]),
    [
      ["q1-p1", "covered"],
      ["q1-p2", "covered"],
      ["q1-p3", "partial"],
      ["q1-p4", "covered"],
      ["q1-p5", "missed"],
    ],
  );
  assert.equal(res.items[0]?.note, "准确概括顶层规划");
  assert.deepEqual(res.items[4]?.errorCauses, ["material-miss"]);
});

test("parseShenlunAiFeedback supports 0-based numeric/string index, pointId, and fuzzy title/label matching", () => {
  const zeroBasedRaw = `
\`\`\`shenlun-grading-json
{
  "estimatedScore": 16,
  "points": [
    { "index": 0, "status": "hit" },
    { "index": "1", "hit": false, "feedback": "未提及西安对诗" }
  ]
}
\`\`\`
`;
  const zeroRes = parseShenlunAiFeedback({
    rawText: zeroBasedRaw,
    question: SMALL_QUESTION,
  });
  assert.equal(zeroRes.parseWarning, null);
  assert.deepEqual(
    zeroRes.items.map((it) => [it.itemId, it.status]),
    [
      ["q1-p1", "covered"],
      ["q1-p2", "missed"],
    ],
  );
  assert.equal(zeroRes.items[1]?.note, "未提及西安对诗");

  const pointIdAndFuzzyRaw = `
\`\`\`json
{
  "points": [
    { "pointId": "q1-p1", "status": "covered" },
    { "title": "2. 西安对诗与潮玩文创", "status": "partial" }
  ]
}
\`\`\`
`;
  const fuzzyRes = parseShenlunAiFeedback({
    rawText: pointIdAndFuzzyRaw,
    question: SMALL_QUESTION,
  });
  assert.equal(fuzzyRes.parseWarning, null);
  assert.deepEqual(
    fuzzyRes.items.map((it) => [it.itemId, it.status]),
    [
      ["q1-p1", "covered"],
      ["q1-p2", "partial"],
    ],
  );
});
