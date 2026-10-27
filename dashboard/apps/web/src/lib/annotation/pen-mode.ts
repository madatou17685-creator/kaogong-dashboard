const PEN_MODE_KEY = "kg:annotation:pen-seen";

/**
 * 会话级笔模式（T9.11c 收尾）
 *
 * 任一题卡见过 Pencil 后，后续题卡都忽略 touch（手掌/手指）。
 * 只在事件处理器里调用；不要在 render 里读写，避免 hydration 不一致。
 * 只用 sessionStorage，不写 localStorage。
 */

let cached = false;

export function hasSeenPen(): boolean {
  if (cached) return true;
  if (typeof window === "undefined") return false;
  try {
    cached = window.sessionStorage.getItem(PEN_MODE_KEY) === "1";
  } catch {
    cached = false;
  }
  return cached;
}

export function markPenSeen(): void {
  cached = true;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(PEN_MODE_KEY, "1");
  } catch {
    // sessionStorage 不可用时只保留模块缓存
  }
}
