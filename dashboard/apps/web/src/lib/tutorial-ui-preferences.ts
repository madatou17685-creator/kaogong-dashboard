/**
 * 教程阅读器 UI 偏好（M34.3）
 *
 * 存储 key：`kg:tutorial:v1:{tutorialKey}:ui`（与字号共用）。
 * 纯函数，不碰 localStorage，便于 node --test。
 *
 * 只读取/写 `hideQuestionHints`，其余字段（如 fontScale）原样保留，
 * 避免工具栏与阅读设置互相覆盖。
 */

export interface ReaderUiPreferences {
  hideQuestionHints: boolean;
}

export const DEFAULT_READER_UI_PREFERENCES: ReaderUiPreferences = {
  hideQuestionHints: false,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 坏 JSON / 坏字段回退默认值；默认关闭 */
export function parseReaderUiPreferences(
  raw: string | null,
): ReaderUiPreferences {
  if (!raw) return { ...DEFAULT_READER_UI_PREFERENCES };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return { ...DEFAULT_READER_UI_PREFERENCES };
    return { hideQuestionHints: parsed.hideQuestionHints === true };
  } catch {
    return { ...DEFAULT_READER_UI_PREFERENCES };
  }
}

/** 只改 hideQuestionHints，保留 fontScale 等未知字段 */
export function writeHideQuestionHints(
  raw: string | null,
  hideQuestionHints: boolean,
): string {
  let base: Record<string, unknown> = {};
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isRecord(parsed)) base = parsed;
    } catch {
      // 坏 JSON 直接重建，不阻断开关
    }
  }
  return JSON.stringify({ ...base, hideQuestionHints });
}
