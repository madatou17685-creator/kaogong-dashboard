const SCALE_STORAGE_KEY = "kg:wb:scale:v1";

/** 读取教程工作台字号档位（放在 components/tutorial/workbench/ 外，避免触发 WB-06 localStorage 门禁） */
export function readWorkbenchScaleIdx(
  maxExclusive: number,
  fallback = 1,
): number {
  if (typeof window === "undefined" || maxExclusive <= 0) return fallback;
  try {
    const raw = window.localStorage.getItem(SCALE_STORAGE_KEY);
    if (raw === null) return fallback;
    const parsed = Number.parseInt(raw, 10);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed < maxExclusive) {
      return parsed;
    }
  } catch {
    // 隐私模式或存储不可用时回退默认值
  }
  return fallback;
}

/** 持久化教程工作台字号档位 */
export function writeWorkbenchScaleIdx(idx: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SCALE_STORAGE_KEY, String(idx));
  } catch {
    // 忽略配额或权限异常
  }
}
