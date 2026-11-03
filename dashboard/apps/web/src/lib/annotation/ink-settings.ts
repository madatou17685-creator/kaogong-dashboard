import {
  INK_PEN_SIZE_PX,
  INK_STROKE_OPTIONS_DEFAULT,
  INK_TAPER_RATIO,
  strokeWidthFromPx,
  type InkStrokeOptions,
} from "./ink.ts";

/**
 * 笔触参数（M20.8）
 *
 * 口径对齐上岸啦 `hc-canvas` 的四个滑杆：笔触大小 / 变细程度 / 平滑度 / 流畅度。
 * 参数落盘在 localStorage（全局共享，与上岸啦 globalOptions 一致）；
 * 真正参与渲染的是**落笔时**快照到 `stroke.options` 的那一份，
 * 所以调参数只影响之后写的笔，不会重排旧笔迹。
 */

export interface InkSettings {
  /** 笔触直径（CSS px） */
  sizePx: number;
  /** 变细程度 → perfect-freehand thinning */
  thinning: number;
  /** 平滑度 → perfect-freehand smoothing */
  smoothing: number;
  /** 流畅度 → perfect-freehand streamline */
  streamline: number;
}

export const INK_SETTINGS_STORAGE_KEY = "kg:ink:settings:v1";

export const INK_SETTINGS_DEFAULT: InkSettings = {
  sizePx: INK_PEN_SIZE_PX,
  thinning: INK_STROKE_OPTIONS_DEFAULT.thinning,
  smoothing: INK_STROKE_OPTIONS_DEFAULT.smoothing,
  streamline: INK_STROKE_OPTIONS_DEFAULT.streamline,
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
  thinning: { label: "变细程度", min: 0, max: 1, step: 0.05, digits: 2 },
  smoothing: { label: "平滑度", min: 0, max: 1, step: 0.05, digits: 2 },
  streamline: { label: "流畅度", min: 0, max: 1, step: 0.05, digits: 2 },
};

const INK_SETTING_KEYS: InkSettingKey[] = [
  "sizePx",
  "thinning",
  "smoothing",
  "streamline",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function clampToRange(key: InkSettingKey, value: unknown): number {
  const range = INK_SETTING_RANGES[key];
  const fallback = INK_SETTINGS_DEFAULT[key];
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(range.max, Math.max(range.min, value));
}

/** 任何非法字段各自回落到默认值，不整体丢弃 */
export function sanitizeInkSettings(input: unknown): InkSettings {
  if (!isRecord(input)) return { ...INK_SETTINGS_DEFAULT };
  const next = {} as InkSettings;
  for (const key of INK_SETTING_KEYS) {
    next[key] = clampToRange(key, input[key]);
  }
  return next;
}

/** 落笔时把设置快照成单笔参数 */
export function inkOptionsFromSettings(
  settings: InkSettings,
): InkStrokeOptions {
  return {
    thinning: clampToRange("thinning", settings.thinning),
    smoothing: clampToRange("smoothing", settings.smoothing),
    streamline: clampToRange("streamline", settings.streamline),
    taperRatio: INK_TAPER_RATIO,
  };
}

/** 落笔时按书写面宽度换算归一化线宽 */
export function inkStrokeWidth(settings: InkSettings, widthPx: number): number {
  return strokeWidthFromPx(clampToRange("sizePx", settings.sizePx), widthPx);
}
