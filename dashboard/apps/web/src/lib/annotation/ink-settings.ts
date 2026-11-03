import { INK_PEN_SIZE_PX, strokeWidthFromPx } from "./ink.ts";

/**
 * 笔触参数（M21）
 *
 * 粉笔内核的墨点直径是恒定的（公式 clamp(pressure*0.4,2,4) 结果恒为 2），
 * 没有「变细 / 平滑 / 流畅」这三个可调项——它们是 perfect-freehand 时代的
 * 参数。M21 起面板只留「笔触大小」，值即墨点直径。
 *
 * 参数落盘在 localStorage（全局共享）；真正参与渲染的是**落笔时**
 * 换算进 `stroke.width` 的那一份，所以调参数只影响之后写的笔。
 */

export interface InkSettings {
  /** 墨点直径（CSS px） */
  sizePx: number;
}

/** v2：M21 起只有 sizePx；v1 的旧值由 sanitize 自动降级 */
export const INK_SETTINGS_STORAGE_KEY = "kg:ink:settings:v2";

export const INK_SETTINGS_DEFAULT: InkSettings = {
  sizePx: INK_PEN_SIZE_PX,
};

export type InkSettingKey = keyof InkSettings;

export interface InkSettingRange {
  label: string;
  min: number;
  max: number;
  step: number;
  /** 展示值精度 */
  digits: number;
  unit?: string;
}

export const INK_SETTING_RANGES: Record<InkSettingKey, InkSettingRange> = {
  sizePx: { label: "笔触大小", min: 1, max: 20, step: 0.5, digits: 1, unit: "px" },
};

const INK_SETTING_KEYS: InkSettingKey[] = ["sizePx"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function clampToRange(key: InkSettingKey, value: unknown): number {
  const range = INK_SETTING_RANGES[key];
  const fallback = INK_SETTINGS_DEFAULT[key];
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(range.max, Math.max(range.min, value));
}

/** 任何非法字段各自回落到默认值，不整体丢弃；多余的旧字段（thinning 等）直接忽略 */
export function sanitizeInkSettings(input: unknown): InkSettings {
  if (!isRecord(input)) return { ...INK_SETTINGS_DEFAULT };
  const next = {} as InkSettings;
  for (const key of INK_SETTING_KEYS) {
    next[key] = clampToRange(key, input[key]);
  }
  return next;
}

/** 落笔时按书写面宽度换算归一化线宽 */
export function inkStrokeWidth(settings: InkSettings, widthPx: number): number {
  return strokeWidthFromPx(clampToRange("sizePx", settings.sizePx), widthPx);
}
