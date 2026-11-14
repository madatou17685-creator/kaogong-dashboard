/**
 * KaTeX 公式语义色适配（M35.3）
 *
 * 原站公式用硬编码 `\textcolor{#hex}` 标记语义色。颜色不再按暗色主题
 * 预先提亮，而是映射到 CSS 变量，由 `:root` / `.dark` 各自解析：
 *
 *   绿 #047857 / #34D399      → --formula-positive
 *   蓝 #075985                → --formula-base
 *   棕 #92400E                → --formula-delta
 *   红 #B91C1C / #C81E1E / #BE123C → --formula-negative
 *   紫 #7E22CE                → --formula-base
 *   未知颜色                  → --ink
 *
 * 渲染方式：KaTeX 的 `\textcolor` 不接受 `var(...)`（实测 ParseError），
 * 因此先按原 hex 渲染，再把输出里的 `mathcolor="#hex"` 与
 * `color:#hex` 后处理成 `var(--formula-*)`。纯函数，不改原始 JSON。
 */

/** 源内容十六进制 → 语义 CSS 变量；值必须是 var(...)，不允许输出硬编码 hex。 */
export const FORMULA_COLOR_VARS: Readonly<Record<string, string>> = {
  "#047857": "var(--formula-positive)",
  "#34D399": "var(--formula-positive)",
  "#075985": "var(--formula-base)",
  "#92400E": "var(--formula-delta)",
  "#B91C1C": "var(--formula-negative)",
  "#C81E1E": "var(--formula-negative)",
  "#BE123C": "var(--formula-negative)",
  "#7E22CE": "var(--formula-base)",
};

const FALLBACK_COLOR = "var(--ink)";

const HEX_PATTERN = /#([0-9a-fA-F]{6})\b/g;

/** 单个十六进制 → CSS 变量；大小写不敏感，未知颜色回退 --ink。 */
export function formulaColorVar(hex: string): string {
  return FORMULA_COLOR_VARS[hex.toUpperCase()] ?? FALLBACK_COLOR;
}

/**
 * KaTeX 输后处理：同时替换可见 HTML 的 `color:#hex` 与 MathML 的
 * `mathcolor="#hex"`，避免深浅主题各自写死颜色。
 */
export function applyFormulaColorVars(html: string): string {
  return html
    .replace(/(mathcolor\s*=\s*")(#[0-9a-fA-F]{6})(")/g, (_match, prefix, hex, suffix) => {
      return `${prefix}${formulaColorVar(hex)}${suffix}`;
    })
    .replace(/(color\s*:\s*)(#[0-9a-fA-F]{6})\b/g, (_match, prefix, hex) => {
      return `${prefix}${formulaColorVar(hex)}`;
    });
}

/**
 * 兼容旧调用（校验器只需要 KaTeX 能编译）：颜色适配已移到渲染后的 HTML，
 * 这里原样返回，不再做 HSL 提亮。
 *
 * @deprecated 新代码请用 `applyFormulaColorVars(katex.renderToString(...))`。
 */
export function adaptLatexForDark(tex: string): string {
  return tex;
}

/** 供测试/排查：源 LaTeX 中出现的全部颜色。 */
export function extractFormulaColors(tex: string): string[] {
  return [...tex.matchAll(HEX_PATTERN)].map((match) => match[0]);
}
