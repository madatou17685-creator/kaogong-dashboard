import { INK_DEFAULT_COLOR, normalizeInkColor } from "./ink.ts";

export type InkColorId =
  | "default"
  | "crimson"
  | "brass"
  | "pine"
  | "violet"
  | "ink";

export interface InkColorPreset {
  id: InkColorId;
  label: string;
  hex?: string;
  cssVar?: "--annotation-ink" | "--ink";
  swatch: string;
}

export const INK_COLOR_STORAGE_KEY = "kg:ink:color:v1";
export const INK_DEFAULT_COLOR_ID: InkColorId = "default";

/**
 * 批注与手写草稿板多色笔预设（保持编辑室低饱和高对比基调）。
 */
export const INK_COLOR_PRESETS: readonly InkColorPreset[] = [
  {
    id: "default",
    label: "主笔陶土",
    cssVar: "--annotation-ink",
    swatch: "var(--annotation-ink)",
  },
  {
    id: "crimson",
    label: "朱红",
    hex: "#E06356",
    swatch: "#E06356",
  },
  {
    id: "brass",
    label: "琥珀金",
    hex: "#D6A63E",
    swatch: "#D6A63E",
  },
  {
    id: "pine",
    label: "松绿",
    hex: "#4CA87B",
    swatch: "#4CA87B",
  },
  {
    id: "violet",
    label: "靛紫",
    hex: "#A986DF",
    swatch: "#A986DF",
  },
  {
    id: "ink",
    label: "正文墨色",
    cssVar: "--ink",
    swatch: "var(--ink)",
  },
];

const INK_COLOR_SET = new Set<string>(INK_COLOR_PRESETS.map((p) => p.id));

/** 判断给定值是否为受支持的画笔颜色 ID */
export function isInkColorId(value: unknown): value is InkColorId {
  return typeof value === "string" && INK_COLOR_SET.has(value);
}

/** 校验并清洗存储中的画笔颜色 ID，非法值回退默认主墨色 */
export function sanitizeInkColorId(value: unknown): InkColorId {
  return isInkColorId(value) ? value : INK_DEFAULT_COLOR_ID;
}

/**
 * 将颜色预设解析为 `#rrggbb` 十六进制色值；CSS 变量预设在读取不到或非法时回退默认墨色。
 */
export function resolveInkPresetHex(
  colorId: InkColorId,
  readCssVar?: (name: string) => string,
): string {
  const preset =
    INK_COLOR_PRESETS.find((item) => item.id === colorId) ?? INK_COLOR_PRESETS[0];

  if (!preset) return INK_DEFAULT_COLOR;

  if (preset.hex) {
    return normalizeInkColor(preset.hex) ?? INK_DEFAULT_COLOR;
  }

  if (preset.cssVar) {
    const raw = readCssVar?.(preset.cssVar) ?? "";
    return normalizeInkColor(raw) ?? INK_DEFAULT_COLOR;
  }

  return INK_DEFAULT_COLOR;
}

const LIGHT_TO_DARK_INK: Record<string, string> = {
  "#1e1b3a": "#faf4e8",
  "#bd3c2f": "#ff9486",
};

const DARK_TO_LIGHT_INK: Record<string, string> = {
  "#faf4e8": "#1e1b3a",
  "#ff9486": "#bd3c2f",
};

/**
 * 渲染时按当前明暗主题自适应语义墨色，避免浅色画下的深靛墨（#1e1b3a）
 * 切到深色卡片（#1e1b3a）后完全隐身，或暗色暖白墨切回浅色后看不清。
 */
export function adaptStrokeColorForTheme(color: string, isDark: boolean): string {
  const normalized = normalizeInkColor(color)?.toLowerCase();
  if (!normalized) return isDark ? "#ff9486" : INK_DEFAULT_COLOR;
  const table = isDark ? LIGHT_TO_DARK_INK : DARK_TO_LIGHT_INK;
  return table[normalized] ?? normalized;
}
