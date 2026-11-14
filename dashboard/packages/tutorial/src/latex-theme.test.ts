import assert from "node:assert/strict";
import test from "node:test";
import {
  FORMULA_COLOR_VARS,
  adaptLatexForDark,
  applyFormulaColorVars,
  extractFormulaColors,
  formulaColorVar,
} from "./latex-theme.ts";

test("已知语义色映射到 CSS 变量", () => {
  assert.equal(formulaColorVar("#047857"), "var(--formula-positive)");
  assert.equal(formulaColorVar("#34D399"), "var(--formula-positive)");
  assert.equal(formulaColorVar("#075985"), "var(--formula-base)");
  assert.equal(formulaColorVar("#92400E"), "var(--formula-delta)");
  assert.equal(formulaColorVar("#B91C1C"), "var(--formula-negative)");
  assert.equal(formulaColorVar("#C81E1E"), "var(--formula-negative)");
  assert.equal(formulaColorVar("#BE123C"), "var(--formula-negative)");
  assert.equal(formulaColorVar("#7E22CE"), "var(--formula-base)");
});

test("未知颜色回退 --ink，不再 HSL 提亮", () => {
  assert.equal(formulaColorVar("#123456"), "var(--ink)");
  assert.equal(formulaColorVar("#f8fafc"), "var(--ink)");
});

test("映射表大小写不敏感，且值只能是 var(...)", () => {
  assert.equal(formulaColorVar("#be123c"), formulaColorVar("#BE123C"));
  for (const value of Object.values(FORMULA_COLOR_VARS)) {
    assert.match(value, /^var\(--formula-[a-z]+\)$/);
  }
});

test("渲染后的 color:#hex 与 mathcolor 都替换为变量", () => {
  const html = [
    '<span style="color:#047857">A</span>',
    '<mstyle mathcolor="#BE123C">B</mstyle>',
    '<span style="color: #7E22CE">C</span>',
  ].join("");
  assert.equal(
    applyFormulaColorVars(html),
    [
      '<span style="color:var(--formula-positive)">A</span>',
      '<mstyle mathcolor="var(--formula-negative)">B</mstyle>',
      '<span style="color: var(--formula-base)">C</span>',
    ].join(""),
  );
});

test("同一段 HTML 里的未知色回退 --ink，其他文本不动", () => {
  const html =
    '<span style="color:#075985">B</span>=1+<span style="color:#c81e1e">r</span><span style="color:#123456">x</span>';
  const output = applyFormulaColorVars(html);
  assert.equal(
    output,
    '<span style="color:var(--formula-base)">B</span>=1+<span style="color:var(--formula-negative)">r</span><span style="color:var(--ink)">x</span>',
  );
  assert.ok(!/#075985|#c81e1e|#123456/i.test(output));
});

test("兼容函数不再改 LaTeX 源；颜色在渲染后处理", () => {
  const latex = "\\textcolor{#047857}{现期}";
  assert.equal(adaptLatexForDark(latex), latex);
  assert.deepEqual(extractFormulaColors(latex), ["#047857"]);
});

test("没有颜色时原样返回", () => {
  const latex = "\\text{基期值}=\\frac{\\text{现期值}}{1+r}";
  assert.equal(adaptLatexForDark(latex), latex);
  assert.equal(applyFormulaColorVars(latex), latex);
});
