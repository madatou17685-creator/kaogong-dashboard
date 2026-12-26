import test from "node:test";
import assert from "node:assert/strict";
import {
  INFINITE_DRILL_KINDS,
  generateInfiniteDrillSet,
  gradeInfiniteAnswer,
} from "./infinite-drill.ts";

test("infinite-drill: 固定 seed 生成确定性题目且覆盖 4 类高频题型", () => {
  const first = generateInfiniteDrillSet("mixed", 8, 20261206);
  const second = generateInfiniteDrillSet("mixed", 8, 20261206);
  assert.equal(first.length, 8);
  assert.deepEqual(first, second);
  assert.deepEqual(
    first.slice(0, 4).map((q) => q.kind),
    [...INFINITE_DRILL_KINDS],
  );
});

test("infinite-drill: 4 类题型在容差内判定正确，超差判定错误", () => {
  for (const kind of INFINITE_DRILL_KINDS) {
    const [q] = generateInfiniteDrillSet(kind, 1, 1337);
    assert.ok(q);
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

test("infinite-drill: 混合增长率明确区分基期/现期口径并按精确值与合理容差判分", () => {
  const list = generateInfiniteDrillSet("mixed_growth", 40, 20261226);
  const baseQuestions = list.filter((q) => q.prompt.includes("基期量"));
  const currentQuestions = list.filter((q) => q.prompt.includes("现期量"));
  assert.ok(baseQuestions.length > 0, "应生成基期量口径题目");
  assert.ok(currentQuestions.length > 0, "应生成现期量口径题目");

  for (const q of list) {
    assert.ok(
      q.prompt.includes("基期量") !== q.prompt.includes("现期量"),
      `每题必须明确且仅标注一种口径：${q.prompt}`,
    );
    const match =
      /A 部分(?:基期|现期)量 (\d+)（增速 ([+-]?\d+(?:\.\d+)?)%），B 部分(?:基期|现期)量 (\d+)（增速 ([+-]?\d+(?:\.\d+)?)%）/.exec(
        q.prompt,
      );
    assert.ok(match, `题干格式不匹配：${q.prompt}`);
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
      const approxByCurrent =
        (amountA * rA + amountB * rB) / (amountA + amountB);
      assert.ok(Math.abs(q.expected - exact) < 1e-9);
      assert.ok(q.tolerance.value >= 0.5);
      // 考场现期量近似估算也应落在动态容差内
      assert.equal(
        gradeInfiniteAnswer(q, approxByCurrent.toFixed(2)).correct,
        true,
        `现期近似估算应在合理容差内：${q.prompt}`,
      );
    }
  }
});

test("infinite-drill: gradeInfiniteAnswer 复用 normalizeSuansuanNumber（接受全角/千分位，拒绝科学计数法）", () => {
  const [truncQ] = generateInfiniteDrillSet("trunc_div", 1, 20261226);
  assert.ok(truncQ);
  const rounded = truncQ.expected.toFixed(2);
  // 构造千分位字符串（若整数位 >= 4 位）与全角字符串
  const [intPart, fracPart] = rounded.split(".");
  const withComma = `${intPart!.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${fracPart}`;
  const fullWidth = rounded
    .replace(/[0-9]/g, (c) => "０１２３４５６７８９"[Number(c)] ?? c)
    .replace(/\./g, "．")
    .replace(/-/g, "－");

  const commaRes = gradeInfiniteAnswer(truncQ, `${withComma}%`);
  assert.equal(commaRes.parsed, Number(rounded));
  assert.equal(commaRes.correct, true);

  const fwRes = gradeInfiniteAnswer(truncQ, `${fullWidth}％`);
  assert.equal(fwRes.parsed, Number(rounded));
  assert.equal(fwRes.correct, true);

  // 拒绝科学计数法、双百分号与非法字符串
  for (const invalid of ["1e3", "2E2", "NaN", "Infinity", "12%%", "abc"]) {
    const res = gradeInfiniteAnswer(truncQ, invalid);
    assert.equal(res.parsed, null, `${invalid} should be rejected`);
    assert.equal(res.correct, false, `${invalid} should not pass`);
  }
});
