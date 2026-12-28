import test from "node:test";
import assert from "node:assert/strict";
import {
  INFINITE_DRILL_KINDS,
  generateInfiniteDrillSet,
  gradeInfiniteAnswer,
  gradeInfiniteSubmission,
  infiniteDrillHref,
  parseFractionInput,
  parseInfiniteDrillConfig,
} from "./infinite-drill.ts";

test("infinite-drill: 固定 seed 生成确定性题目且覆盖 9 类高频题型", () => {
  const first = generateInfiniteDrillSet("mixed", 18, 20261206);
  const second = generateInfiniteDrillSet("mixed", 18, 20261206);
  assert.equal(first.length, 18);
  assert.deepEqual(first, second);
  assert.deepEqual(
    first.slice(0, 9).map((q) => q.kind),
    [...INFINITE_DRILL_KINDS],
  );
});

test("infinite-drill: 单数值题型在容差内判定正确，超差判定错误", () => {
  const numericKinds = [
    "trunc_div",
    "interval_growth",
    "mixed_growth",
    "two_period_share",
    "avg_growth",
  ] as const;
  for (const kind of numericKinds) {
    const [q] = generateInfiniteDrillSet(kind, 1, 1337);
    assert.ok(q);
    assert.equal(q.answerMode, "number");
    const ok = gradeInfiniteAnswer(q, q.expected.toFixed(2));
    assert.equal(ok.correct, true, `${kind} exact should pass`);

    const farValue = q.expected + Math.max(5, Math.abs(q.expected) * 0.25);
    const bad = gradeInfiniteAnswer(q, String(farValue));
    assert.equal(bad.correct, false, `${kind} far value should fail`);

    const empty = gradeInfiniteAnswer(q, "  ");
    assert.equal(empty.parsed, null);
    assert.equal(empty.correct, false);
  }
});

test("infinite-drill: 化除为乘 70%/30% 分布、精准容差及漏贴 ±r² 补丁提醒", () => {
  // generateInfiniteDrillSet 单组上限 50 题，取两组不同 seed 合计 100 题校验分布
  const set = [
    ...generateInfiniteDrillSet("div_to_mul", 50, 20261228),
    ...generateInfiniteDrillSet("div_to_mul", 50, 20261229),
  ];
  assert.equal(set.length, 100);
  const negCount = set.filter((q) => (q.ratePct ?? 0) < 0).length;
  assert.ok(negCount >= 55 && negCount <= 85, `负增长占比异常：${negCount}/100`);

  for (const q of set) {
    assert.equal(q.answerMode, "pair");
    assert.ok(q.ratePct !== undefined && Math.abs(q.ratePct) <= 10.0 && Math.abs(q.ratePct) >= 1.5);
    assert.ok(q.xTolerance !== undefined && q.expectedX !== undefined);
    // 确认 X 容差为 max(1, 2.5% * |expectedX|)
    const expectedXTol = Math.max(1, Math.abs(q.expectedX) * 0.025);
    assert.ok(Math.abs(q.xTolerance - expectedXTol) < 1e-6);

    // 精确值取整应通过
    const exactRes = gradeInfiniteSubmission(q, {
      kind: "pair",
      a: String(Math.round(q.expectedA!)),
      x: String(Math.round(q.expectedX!)),
    });
    assert.equal(exactRes.correct, true, `精确值应通过：${q.prompt}`);
  }

  // 找一道 |R| >= 5% 的题，模拟忘记贴 ±r² 补丁（直接答粗算 B*r）
  const sample = set.find((q) => Math.abs(q.ratePct ?? 0) >= 5 && (q.current ?? 0) >= 5000);
  assert.ok(sample);
  const roughX = Math.round(
    Math.sign(sample.ratePct!) * sample.current! * (Math.abs(sample.ratePct!) / 100),
  );
  const res = gradeInfiniteSubmission(sample, {
    kind: "pair",
    a: String(Math.round(sample.expectedA!)),
    x: String(roughX),
  });
  assert.equal(res.xCorrect, false, "漏贴 ±r² 补丁时 X 应被拦截");
  assert.equal(res.correct, false);
  assert.ok(res.patchHint && res.patchHint.includes("补丁"), `应触发补丁提醒：${res.detail}`);
});

test("infinite-drill: 415 份数法双格判分且 R 贴近 ±1/n", () => {
  const set = generateInfiniteDrillSet("method_415", 20, 415415);
  for (const q of set) {
    assert.equal(q.answerMode, "pair");
    assert.equal(q.recommendedMethod, "method_415");
    const ok = gradeInfiniteSubmission(q, {
      kind: "pair",
      a: String(Math.round(q.expectedA!)),
      x: String(Math.round(q.expectedX!)),
    });
    assert.equal(ok.correct, true);
    const bad = gradeInfiniteSubmission(q, {
      kind: "pair",
      a: String(Math.round(q.expectedA! * 1.15)),
      x: String(Math.round(q.expectedX!)),
    });
    assert.equal(bad.correct, false);
  }
});

test("infinite-drill: 选招 + 计算综合题覆盖三类招式且校验选招对错", () => {
  const set = generateInfiniteDrillSet("div_convert_route", 60, 999888);
  const methods = new Set(set.map((q) => q.recommendedMethod));
  assert.ok(methods.has("div_to_mul"));
  assert.ok(methods.has("method_415"));
  assert.ok(methods.has("assume"));

  const q = set[0]!;
  assert.equal(q.answerMode, "route_pair");
  const wrongMethod =
    q.recommendedMethod === "div_to_mul" ? "assume" : "div_to_mul";

  // 未选招直接报错
  const missing = gradeInfiniteSubmission(q, {
    kind: "route_pair",
    method: null,
    a: String(Math.round(q.expectedA!)),
    x: String(Math.round(q.expectedX!)),
  });
  assert.equal(missing.parsed, null);
  assert.equal(missing.correct, false);

  // 选错招但算对仍判错
  const wrongRoute = gradeInfiniteSubmission(q, {
    kind: "route_pair",
    method: wrongMethod,
    a: String(Math.round(q.expectedA!)),
    x: String(Math.round(q.expectedX!)),
  });
  assert.equal(wrongRoute.methodCorrect, false);
  assert.equal(wrongRoute.aCorrect, true);
  assert.equal(wrongRoute.xCorrect, true);
  assert.equal(wrongRoute.correct, false);

  // 选对招且算对判对
  const right = gradeInfiniteSubmission(q, {
    kind: "route_pair",
    method: q.recommendedMethod!,
    a: String(Math.round(q.expectedA!)),
    x: String(Math.round(q.expectedX!)),
  });
  assert.equal(right.methodCorrect, true);
  assert.equal(right.correct, true);
});

test("infinite-drill: 百化分支持分数/全角斜杠/直填分母与口算应用", () => {
  assert.deepEqual(parseFractionInput("1/7", 1), { num: 1, den: 7 });
  assert.deepEqual(parseFractionInput("１／７", 1), { num: 1, den: 7 });
  assert.deepEqual(parseFractionInput("7", 1), { num: 1, den: 7 });
  assert.equal(parseFractionInput("8", 3), null);
  assert.deepEqual(parseFractionInput("3/8", 3), { num: 3, den: 8 });

  const set = generateInfiniteDrillSet("frac_convert", 60, 202601);
  assert.ok(set.some((q) => q.answerMode === "fraction"));
  assert.ok(set.some((q) => q.title.includes("分数转百分数")));
  assert.ok(set.some((q) => q.title.includes("口算应用")));

  const fracQ = set.find((q) => q.answerMode === "fraction" && q.expectedFraction?.num === 1);
  assert.ok(fracQ);
  assert.equal(
    gradeInfiniteSubmission(fracQ, {
      kind: "fraction",
      value: String(fracQ.expectedFraction!.den),
    }).correct,
    true,
  );
  assert.equal(
    gradeInfiniteSubmission(fracQ, {
      kind: "fraction",
      value: `1/${fracQ.expectedFraction!.den + 1}`,
    }).correct,
    false,
  );
});

test("infinite-drill: 平均数增长率公式准确且 ±0.3pp 容差生效", () => {
  const set = generateInfiniteDrillSet("avg_growth", 20, 777666);
  for (const q of set) {
    const match = /分子总量增速 a = ([+-]?\d+(?:\.\d+)?)%，分母份数增速 b = ([+-]?\d+(?:\.\d+)?)%/.exec(q.prompt);
    assert.ok(match);
    const a = Number(match[1]);
    const b = Number(match[2]);
    const exact = (a - b) / (1 + b / 100);
    assert.ok(Math.abs(q.expected - exact) < 1e-9);
    assert.equal(gradeInfiniteAnswer(q, (exact + 0.25).toFixed(2)).correct, true);
    assert.equal(gradeInfiniteAnswer(q, (exact + 0.45).toFixed(2)).correct, false);
  }
});

test("infinite-drill: 混合增长率明确区分基期/现期口径并按精确值与合理容差判分", () => {
  const list = generateInfiniteDrillSet("mixed_growth", 40, 20261226);
  const baseQuestions = list.filter((q) => q.prompt.includes("基期量"));
  const currentQuestions = list.filter((q) => q.prompt.includes("现期量"));
  assert.ok(baseQuestions.length > 0);
  assert.ok(currentQuestions.length > 0);

  for (const q of list) {
    assert.ok(q.prompt.includes("基期量") !== q.prompt.includes("现期量"));
    const match =
      /A 部分(?:基期|现期)量 (\d+)（增速 ([+-]?\d+(?:\.\d+)?)%），B 部分(?:基期|现期)量 (\d+)（增速 ([+-]?\d+(?:\.\d+)?)%）/.exec(
        q.prompt,
      );
    assert.ok(match);
    const amountA = Number(match[1]);
    const rA = Number(match[2]);
    const amountB = Number(match[3]);
    const rB = Number(match[4]);

    if (q.prompt.includes("基期量")) {
      const exact = (amountA * rA + amountB * rB) / (amountA + amountB);
      assert.ok(Math.abs(q.expected - exact) < 1e-9);
      assert.equal(q.tolerance.value, 0.5);
    } else {
      const baseA = amountA / (1 + rA / 100);
      const baseB = amountB / (1 + rB / 100);
      const exact = ((amountA + amountB) / (baseA + baseB) - 1) * 100;
      const approxByCurrent = (amountA * rA + amountB * rB) / (amountA + amountB);
      assert.ok(Math.abs(q.expected - exact) < 1e-9);
      assert.equal(gradeInfiniteAnswer(q, approxByCurrent.toFixed(2)).correct, true);
    }
  }
});

test("infinite-drill: URL 参数解析与链接构造", () => {
  const ok = parseInfiniteDrillConfig({
    kind: "div_to_mul",
    count: "20",
    practice: "timed",
    seed: "abc_123",
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.config.kind, "div_to_mul");
    assert.equal(ok.config.count, 20);
    assert.equal(ok.config.practiceMode, "timed");
    assert.equal(
      infiniteDrillHref(ok.config),
      "/suansuan/infinite?kind=div_to_mul&count=20&practice=timed&seed=abc_123",
    );
  }
  assert.equal(parseInfiniteDrillConfig({ kind: "unknown" }).ok, false);
  assert.equal(parseInfiniteDrillConfig({ count: "99" }).ok, false);
  assert.equal(parseInfiniteDrillConfig({ practice: "bad" }).ok, false);
  assert.equal(
    infiniteDrillHref({ mode: "review", practiceMode: "practice" }),
    "/suansuan/infinite?mode=review&practice=practice",
  );
});

test("infinite-drill: gradeInfiniteAnswer 复用 normalizeSuansuanNumber", () => {
  const [truncQ] = generateInfiniteDrillSet("trunc_div", 1, 20261226);
  assert.ok(truncQ);
  const rounded = truncQ.expected.toFixed(2);
  const [intPart, fracPart] = rounded.split(".");
  const withComma = `${intPart!.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${fracPart}`;
  const fullWidth = rounded
    .replace(/[0-9]/g, (c) => "０１２３４５６７８９"[Number(c)] ?? c)
    .replace(/\./g, "．")
    .replace(/-/g, "－");

  assert.equal(gradeInfiniteAnswer(truncQ, `${withComma}%`).correct, true);
  assert.equal(gradeInfiniteAnswer(truncQ, `${fullWidth}％`).correct, true);
  for (const invalid of ["1e3", "2E2", "NaN", "Infinity", "12%%", "abc"]) {
    const res = gradeInfiniteAnswer(truncQ, invalid);
    assert.equal(res.parsed, null);
    assert.equal(res.correct, false);
  }
});
