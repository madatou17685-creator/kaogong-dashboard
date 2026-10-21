/**
 * KaTeX 暗色适配（任务书 §8.1.1）
 *
 * 原站公式用硬编码 `\textcolor{#hex}` 标记语义色：
 *   绿 #047857 现期 / 正向 → --positive #34D399
 *   蓝 #075985 基期 / 基准 → --accent   #2DD4BF
 *   棕 #92400e 增长量 / 变化 → --warning #FBBF24
 *   红 #B91C1C / #c81e1e 下降 / 负向 → --negative #F87171
 *
 * 未知深色：提升到 HSL 70% 亮度、保持色相；已够亮的颜色原样保留。
 * 纯函数，不改原始 JSON，可被 node --test 直接覆盖。
 */

const KNOWN_COLORS: Record<string, string> = {
  "#047857": "#34D399",
  "#075985": "#2DD4BF",
  "#92400E": "#FBBF24",
  "#B91C1C": "#F87171",
  "#C81E1E": "#F87171",
};

const HEX_PATTERN = /#([0-9a-fA-F]{6})\b/g;

interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface Hsl {
  h: number;
  s: number;
  l: number;
}

function parseHex(value: string): Rgb {
  return {
    r: Number.parseInt(value.slice(1, 3), 16),
    g: Number.parseInt(value.slice(3, 5), 16),
    b: Number.parseInt(value.slice(5, 7), 16),
  };
}

function toHex({ r, g, b }: Rgb): string {
  const channel = (value: number): string =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, "0")
      .toUpperCase();
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

function toLinear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045
    ? value / 12.92
    : ((value + 0.055) / 1.055) ** 2.4;
}

/** WCAG 相对亮度（0–1） */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = parseHex(hex);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  const delta = max - min;

  if (delta === 0) return { h: 0, s: 0, l };

  const s = delta / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === rr) h = ((gg - bb) / delta) % 6;
  else if (max === gg) h = (bb - rr) / delta + 2;
  else h = (rr - gg) / delta + 4;

  return { h: (h * 60 + 360) % 360, s, l };
}

function hslToRgb({ h, s, l }: Hsl): Rgb {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = (h % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const m = l - c / 2;

  let rgb: [number, number, number];
  if (hp < 1) rgb = [c, x, 0];
  else if (hp < 2) rgb = [x, c, 0];
  else if (hp < 3) rgb = [0, c, x];
  else if (hp < 4) rgb = [0, x, c];
  else if (hp < 5) rgb = [x, 0, c];
  else rgb = [c, 0, x];

  return {
    r: (rgb[0] + m) * 255,
    g: (rgb[1] + m) * 255,
    b: (rgb[2] + m) * 255,
  };
}

/** 未知深色 → HSL 70% 亮度，保持色相与饱和度 */
function liftForDark(hex: string): string {
  const hsl = rgbToHsl(parseHex(hex));
  return toHex(hslToRgb({ ...hsl, l: 0.7 }));
}

export function adaptLatexForDark(tex: string): string {
  return tex.replace(HEX_PATTERN, (match) => {
    const normalized = match.toUpperCase();
    const known = KNOWN_COLORS[normalized];
    if (known) return known;

    const luminance = relativeLuminance(normalized);
    if (luminance < 0.55) return liftForDark(normalized);
    return normalized;
  });
}
