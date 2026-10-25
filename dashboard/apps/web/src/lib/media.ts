/**
 * 媒体宽度上限归一化（M14.4）
 *
 * 作者稿里的 `maxWidth` 是「不超过这个宽度」，但直接写成 `52rem` 会让
 * 网格/弹性子项按 832px 计算 min-content，在 768/390 下撑破正文列。
 * 统一包一层 `min(<值>, 100%)`，让上限永远不超过父容器。
 *
 * 已经写成 `min(...)` 的值保持原样，避免重复包裹。
 */
export function clampMaxWidth(value?: string): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (/^min\(/iu.test(trimmed)) return trimmed;
  return `min(${trimmed}, 100%)`;
}
