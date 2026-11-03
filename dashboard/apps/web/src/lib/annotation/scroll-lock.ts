/**
 * 书写滚动防护（M20.9）
 *
 * 只靠 `touch-action: none` 不够：手掌或第二根手指落在书写层上时，
 * iOS Safari 仍可能把这次触摸当成滚动手势（手势从邻近滚动容器开始、
 * 或还有动量残留时尤其明显），表现为「一边写一边屏幕跟着走」。
 *
 * 上岸啦的 `hc-canvas` 做法是直接在画布上挂非 passive 的
 * `touchstart` / `touchmove` / `dblclick` 并 `preventDefault()`。这里照做，
 * 另外补一层：一笔期间在 document 捕获阶段挡住 `touchmove`，
 * 这样手掌落在画布外也滚不动。
 */

function preventScroll(event: Event): void {
  if (event.cancelable) event.preventDefault();
}

/**
 * 常驻绑定在书写层上：挡住从画布开始的滚动、双击缩放与长按选择。
 * 返回解绑函数。
 */
export function bindScrollBlock(element: HTMLElement): () => void {
  element.addEventListener("touchstart", preventScroll, { passive: false });
  element.addEventListener("touchmove", preventScroll, { passive: false });
  element.addEventListener("dblclick", preventScroll);

  return () => {
    element.removeEventListener("touchstart", preventScroll);
    element.removeEventListener("touchmove", preventScroll);
    element.removeEventListener("dblclick", preventScroll);
  };
}

/**
 * 一笔期间锁住整页滚动：手掌落在书写层之外（输入框、工具条、页边）
 * 时也不会把页面带走。抬笔即解，不影响正常浏览。
 */
export function lockPageScroll(): () => void {
  if (typeof document === "undefined") return () => {};
  document.addEventListener("touchmove", preventScroll, {
    passive: false,
    capture: true,
  });

  return () => {
    document.removeEventListener("touchmove", preventScroll, { capture: true });
  };
}
