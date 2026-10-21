import assert from "node:assert/strict";
import test from "node:test";
import {
  adaptLatexForDark,
  relativeLuminance,
} from "./latex-theme.ts";

test("已知语义色按令牌替换", () => {
  assert.equal(
    adaptLatexForDark("\\textcolor{#047857}{现期}"),
    "\\textcolor{#34D399}{现期}",
  );
  assert.equal(
    adaptLatexForDark("\\textcolor{#075985}{基期}"),
    "\\textcolor{#2DD4BF}{基期}",
  );
  assert.equal(
    adaptLatexForDark("\\textcolor{#92400e}{增量}"),
    "\\textcolor{#FBBF24}{增量}",
  );
  assert.equal(
    adaptLatexForDark("\\textcolor{#B91C1C}{下降}"),
    "\\textcolor{#F87171}{下降}",
  );
  assert.equal(
    adaptLatexForDark("\\textcolor{#c81e1e}{下降小写}"),
    "\\textcolor{#F87171}{下降小写}",
  );
});

test("未知深色提升到 70% 亮度并保持色相", () => {
  const original = "#123456";
  const adapted = adaptLatexForDark(`\\textcolor{${original}}{x}`);
  const match = /^\\textcolor\{(#[0-9A-F]{6})\}/.exec(adapted);
  assert.ok(match?.[1], adapted);

  const lifted = match[1];
  assert.equal(lifted.length, 7);
  assert.ok(relativeLuminance(lifted) > relativeLuminance(original));

  // 色相保持：蓝色通道仍最大，且结果足够亮
  const r = Number.parseInt(lifted.slice(1, 3), 16);
  const g = Number.parseInt(lifted.slice(3, 5), 16);
  const b = Number.parseInt(lifted.slice(5, 7), 16);
  assert.ok(b > r && b > g, `${lifted} 应保持蓝色色相`);
});

test("已够亮的未知色原样保留（仅规范为大写）", () => {
  assert.equal(
    adaptLatexForDark("\\textcolor{#f8fafc}{浅}"),
    "\\textcolor{#F8FAFC}{浅}",
  );
});

test("同一公式里的多个颜色都被替换，其余文本不动", () => {
  const input =
    "\\frac{\\textcolor{#075985}{B}}{\\textcolor{#047857}{C}}=1+\\textcolor{#c81e1e}{r}";
  const output = adaptLatexForDark(input);
  assert.equal(
    output,
    "\\frac{\\textcolor{#2DD4BF}{B}}{\\textcolor{#34D399}{C}}=1+\\textcolor{#F87171}{r}",
  );
  assert.ok(!/#075985|#047857|#c81e1e/i.test(output));
});

test("没有颜色时原样返回", () => {
  const latex = "\\text{基期值}=\\frac{\\text{现期值}}{1+r}";
  assert.equal(adaptLatexForDark(latex), latex);
});
