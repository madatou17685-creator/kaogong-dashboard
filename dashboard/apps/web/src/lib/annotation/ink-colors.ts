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
