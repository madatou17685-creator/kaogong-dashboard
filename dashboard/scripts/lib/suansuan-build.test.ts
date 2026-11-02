import assert from "node:assert/strict";
import test from "node:test";
import {
  applyKeysToSet,
  buildBank,
  buildManifest,
  buildSetQuestions,
  computeCompareAnswer,
  computeExactA,
  computeSumExact,
  hasBuildErrors,
  roundHalfUp,
  validateRaw,
  type RawBank,
  type RawKeys,
  type RawSet,
} from "./suansuan-build.ts";
import { computeBankHash } from "../../packages/suansuan/src/bank.ts";
import type {
  SuansuanManifestSourceFile,
  SuansuanQuestion,
} from "../../packages/suansuan/src/types.ts";

const SOURCE_FILES: SuansuanManifestSourceFile[] = [
  {
    path: "61期/题本/作业.pdf",
    sha256: "a".repeat(64),
    bytes: 1024,
    role: "workbook",
  },
];

function makeKeys(questions: RawSet["questions"]): RawKeys {
  return {
    sum: questions.sum.map((question) => ({
      value: computeSumExact(question.operands),
      operands: question.operands,
    })),
    subtract: questions.subtract.map((question) => ({
      value: question.left - question.right,
      operands: [question.left, question.right],
    })),
    multiply: questions.multiply.map((question) => ({
      value: roundHalfUp((question.base * question.ratePct) / 100, 1),
      operands: [question.base, question.ratePct],
    })),
    divide: questions.divide.map((question) => ({
      numerator: question.numerator,
      denominator: question.denominator,
      valuePct: roundHalfUp((question.numerator / question.denominator) * 100, 2),
    })),
    compare: questions.compare.map((question) => ({
      left: question.left,
      right: question.right,
      symbol: computeCompareAnswer(question.left, question.right),
    })),
    assume: questions.assume.map((question) => {
      const a = roundHalfUp(computeExactA(question.current, question.ratePct), 0);
      return {
        current: question.current,
        ratePct: question.ratePct,
        a,
        x: question.current - a,
      };
    }),
  };
}

function makeSet(
  cohort: 61 | 62,
  assignment: number,
  withAnswer = !(cohort === 62 && assignment === 13),
): RawSet {
  const offset = cohort * 1000 + assignment * 100;
  const questions: RawSet["questions"] = {
    sum: Array.from({ length: 2 }, (_, index) => ({
      operands: [100 + offset + index, 200, 300, 400],
    })),
    subtract: Array.from({ length: 4 }, (_, index) => ({
      left: 10 + offset + index,
      right: 3,
    })),
    multiply: Array.from({ length: 8 }, (_, index) => ({
      base: 100 + offset + index,
      ratePct: 12.5,
    })),
    divide: Array.from({ length: 14 }, (_, index) => ({
      numerator: 100 + offset + index,
      denominator: 400,
    })),
    compare: Array.from({ length: 4 }, (_, index) => ({
      left: { numerator: 1 + offset + index, denominator: 2 },
      right: { numerator: 1, denominator: 3 },
    })),
    assume: Array.from({ length: 15 }, (_, index) => ({
      current: 1000 + offset + index,
      ratePct: 10,
    })),
  };
  return {
    cohort,
    assignment,
    workbook: {
      path: `source/${cohort}期/作业.pdf`,
      pdfPages: [assignment * 2 + 1, assignment * 2 + 2],
    },
    answer: withAnswer
      ? {
          path: `source/${cohort}期/答案/速算练习${assignment}.pdf`,
          pdfPages: [1, 2],
        }
      : null,
    questions,
    keys: withAnswer ? makeKeys(questions) : null,
  };
}

function makeRaw(): RawBank {
  const sets: RawSet[] = [];
  for (const cohort of [61, 62] as const) {
    for (let assignment = 1; assignment <= 14; assignment += 1) {
      sets.push(makeSet(cohort, assignment));
    }
  }
  return { schemaVersion: 1, sourceRoot: "/tmp/source", sets };
}

test("roundHalfUp：乘法 .05 边界按半入，不受二进制误差影响", () => {
  assert.equal(roundHalfUp(17.25, 1), 17.3);
  assert.equal(roundHalfUp(74.85, 1), 74.9);
  assert.equal(roundHalfUp(71.05, 1), 71.1);
  assert.equal(roundHalfUp(344.85, 1), 344.9);
  assert.equal(roundHalfUp(80937.5, 0), 80938);
  assert.equal(roundHalfUp(13.2803, 2), 13.28);
});

test("公式：求和 / 比较 / 精确 A", () => {
  assert.equal(computeSumExact([1, 2, 3, 4]), 10);
  assert.equal(
    computeCompareAnswer(
      { numerator: 985, denominator: 4267 },
      { numerator: 400, denominator: 9059 },
    ),
    ">",
  );
  assert.equal(computeExactA(95830, 18.4), 80937.5);
});

test("buildSetQuestions：ID / 页码 / 分节 / 计算值", () => {
  const set = makeSet(61, 1);
  const questions = buildSetQuestions(set);
  assert.equal(questions.length, 47);
  assert.equal(questions[0]?.id, "ss-61-01-sum-01");
  assert.equal(questions[1]?.id, "ss-61-01-sum-02");
  assert.equal(questions[2]?.id, "ss-61-01-subtract-01");
  assert.equal(questions[45]?.id, "ss-61-01-assume-14");
  assert.equal(questions[46]?.id, "ss-61-01-assume-15");
  const sum = questions[0];
  assert.equal(sum?.type, "sum");
  if (sum?.type === "sum") {
    assert.equal(sum.exact, sum.operands.reduce((total, value) => total + value, 0));
    assert.equal(sum.answer, sum.exact);
    assert.equal(sum.source.workbookPdfPage, 3);
    assert.equal(sum.source.workbookPrintedPage, 2);
    assert.equal(sum.source.answerPdfPage, 1);
  }
  const assume = questions[46];
  assert.equal(assume?.type, "assume");
  if (assume?.type === "assume") {
    assert.equal(assume.source.workbookPdfPage, 4);
    assert.equal(assume.source.workbookPrintedPage, 3);
    assert.equal(assume.source.answerPdfPage, 2);
    assert.equal(assume.answerA + assume.answerX, assume.current);
  }
});

test("buildSetQuestions：62-13 无答案时全部 missing/computed", () => {
  const set = makeSet(62, 13);
  const questions = buildSetQuestions(set);
  assert.equal(questions.length, 47);
  for (const question of questions) {
    assert.equal(question.keyStatus, "missing");
    assert.equal(question.answerSource, "computed");
    assert.equal(question.source.answerPdfPage, null);
  }
});

test("applyKeysToSet：47 题全部 matched，答案取 key 值", () => {
  const set = makeSet(61, 1);
  const questions = buildSetQuestions(set);
  const applied = applyKeysToSet(set, questions);
  assert.equal(applied.parity.matched, 47);
  assert.equal(applied.parity.missing, 0);
  assert.equal(applied.parity.excluded.length, 0);
  assert.equal(applied.parity.unexplained, 0);
  assert.equal(hasBuildErrors(applied.issues), false);
  for (const question of applied.questions) {
    assert.equal(question.keyStatus, "matched");
    assert.equal(question.answerSource, "key");
  }
});

test("applyKeysToSet：假设分配 A+X≠B → excluded，保留公式值", () => {
  const set = makeSet(61, 1);
  const questions = buildSetQuestions(set);
  const first = set.keys?.assume[0];
  assert.ok(first);
  first.x += 1;
  const applied = applyKeysToSet(set, questions);
  assert.equal(applied.parity.matched, 46);
  assert.equal(applied.parity.excluded.length, 1);
  assert.equal(applied.parity.excluded[0]?.id, "ss-61-01-assume-01");
  assert.match(applied.parity.excluded[0]?.reason ?? "", /A\+X/);
  const question = applied.questions.find(
    (item) => item.id === "ss-61-01-assume-01",
  );
  assert.equal(question?.keyStatus, "excluded");
  assert.equal(question?.answerSource, "computed");
});

test("applyKeysToSet：比较题操作数不一致 → excluded", () => {
  const set = makeSet(61, 1);
  const questions = buildSetQuestions(set);
  const first = set.keys?.compare[0];
  assert.ok(first);
  first.right = { numerator: 999999, denominator: 3 };
  const applied = applyKeysToSet(set, questions);
  assert.equal(applied.parity.excluded.length, 1);
  assert.equal(applied.parity.excluded[0]?.id, "ss-61-01-compare-01");
  assert.match(applied.parity.excluded[0]?.reason ?? "", /操作数/);
});

test("applyKeysToSet：重复 key 与未匹配 key 计入 unexplained", () => {
  const set = makeSet(61, 1);
  const questions = buildSetQuestions(set);
  const duplicate = set.keys?.sum[0];
  assert.ok(duplicate);
  set.keys?.sum.push({ ...duplicate });
  const applied = applyKeysToSet(set, questions);
  assert.equal(applied.parity.unexplained, 1);
  assert.equal(hasBuildErrors(applied.issues), true);

  const set2 = makeSet(61, 1);
  const questions2 = buildSetQuestions(set2);
  const firstKey = set2.keys?.sum[0];
  assert.ok(firstKey);
  firstKey.operands = [999999, 1, 1, 1];
  const applied2 = applyKeysToSet(set2, questions2);
  assert.equal(applied2.parity.unexplained, 2);
  assert.equal(hasBuildErrors(applied2.issues), true);
});

test("validateRaw：28 套通过；缺套 / 数量错 / 分母 0 拒绝", () => {
  const raw = makeRaw();
  const valid = validateRaw(raw);
  assert.equal(valid.issues.length, 0);
  assert.ok(valid.raw);

  const missing = makeRaw();
  missing.sets = missing.sets.filter(
    (set) => !(set.cohort === 62 && set.assignment === 14),
  );
  assert.ok(validateRaw(missing).issues.some((issue) => issue.code === "raw-set-missing"));

  const wrongCount = makeRaw();
  const target = wrongCount.sets.find(
    (set) => set.cohort === 61 && set.assignment === 1,
  );
  assert.ok(target);
  target.questions.sum = target.questions.sum.slice(0, 1);
  assert.ok(validateRaw(wrongCount).issues.some((issue) => issue.code === "raw-count"));

  const zero = makeRaw();
  const zeroTarget = zero.sets.find(
    (set) => set.cohort === 61 && set.assignment === 1,
  );
  assert.ok(zeroTarget);
  const divide = zeroTarget.questions.divide[0];
  assert.ok(divide);
  divide.denominator = 0;
  assert.ok(validateRaw(zero).issues.some((issue) => issue.code === "raw-divide-zero"));
});

test("buildBank：全量合成数据计数 1316 / 1736 / 1269 / 47", () => {
  const raw = makeRaw();
  const result = buildBank({
    raw,
    sourceRoot: "/tmp/source",
    sourceFiles: SOURCE_FILES,
    generatedAt: "2026-11-02T00:00:00.000Z",
  });
  assert.equal(hasBuildErrors(result.issues), false);
  assert.equal(result.bank.questions.length, 1316);
  assert.equal(result.manifest.counts.questions, 1316);
  assert.equal(result.manifest.counts.responses, 1736);
  assert.equal(result.manifest.counts.keyed, 1269);
  assert.equal(result.manifest.counts.computedOnly, 47);
  assert.equal(result.manifest.keyParity.matched, 1269);
  assert.equal(result.manifest.keyParity.missing, 47);
  assert.equal(result.manifest.keyParity.excluded.length, 0);
  assert.equal(result.manifest.keyParity.unexplained, 0);
  assert.equal(result.manifest.counts.byAssignment.length, 28);
  const last = result.manifest.counts.byAssignment.at(-1);
  assert.deepEqual(last, {
    cohort: 62,
    assignment: 14,
    questions: 47,
    responses: 62,
    keyed: 47,
  });
  const missing = result.manifest.counts.byAssignment.find(
    (entry) => entry.cohort === 62 && entry.assignment === 13,
  );
  assert.equal(missing?.keyed, 0);
  assert.equal(result.bank.questions[0]?.id, "ss-61-01-sum-01");
  assert.equal(result.bank.questions.at(-1)?.id, "ss-62-14-assume-15");
});

test("buildManifest：按题型与按期计数", () => {
  const set = makeSet(61, 1);
  const questions = buildSetQuestions(set);
  const applied = applyKeysToSet(set, questions);
  const manifest = buildManifest(
    applied.questions,
    "/tmp/source",
    SOURCE_FILES,
    applied.parity,
    "2026-11-02T00:00:00.000Z",
    computeBankHash(applied.questions),
  );
  assert.equal(manifest.counts.byType.sum, 2);
  assert.equal(manifest.counts.byType.subtract, 4);
  assert.equal(manifest.counts.byType.multiply, 8);
  assert.equal(manifest.counts.byType.divide, 14);
  assert.equal(manifest.counts.byType.compare, 4);
  assert.equal(manifest.counts.byType.assume, 15);
  assert.equal(manifest.counts.byCohort["61"].questions, 47);
  assert.equal(manifest.counts.byCohort["61"].responses, 62);
});

test("computeBankHash：键序不影响，时间戳不参与", () => {
  const question = buildSetQuestions(makeSet(61, 1))[0];
  assert.ok(question);
  const reordered = JSON.parse(JSON.stringify(question)) as Record<string, unknown>;
  const source = reordered["source"] as Record<string, unknown>;
  const reversedSource: Record<string, unknown> = {};
  for (const key of Object.keys(source).reverse()) reversedSource[key] = source[key];
  reordered["source"] = reversedSource;
  const first = computeBankHash([question]);
  const second = computeBankHash([reordered as unknown as SuansuanQuestion]);
  assert.equal(first, second);
  assert.match(first, /^[a-f0-9]{64}$/);
});
