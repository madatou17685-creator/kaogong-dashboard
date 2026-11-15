/**
 * 动效偏好（M38.4）
 *
 * 全局 CSS 只关 `scroll-behavior`，JS 的 smooth scroll 不受其影响，
 * 因此所有滚动调用统一走这里：reduced-motion 为 true 时用 auto。
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function scrollIntoViewSafe(
  el: Element | null | undefined,
  options: ScrollIntoViewOptions = {},
): void {
  if (!el) return;
  el.scrollIntoView({
    ...options,
    behavior: prefersReducedMotion() ? "auto" : (options.behavior ?? "smooth"),
  });
}
