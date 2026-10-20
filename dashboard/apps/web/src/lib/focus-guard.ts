export interface FocusLike {
  tagName: string;
  /** 仅 INPUT 有；其他元素传 undefined */
  type?: string;
  isContentEditable: boolean;
}

/**
 * 焦点是否处于「正在编辑」状态。
 *
 * range 例外：它是连续拖动控件，不是文本输入；聚焦它不应永久停掉
 * 60 秒自动刷新。文本类 input / textarea / select / contenteditable
 * 仍然跳过，避免 router.refresh() 吞掉正在输入的内容。
 */
export function shouldSkipFocusedElement(element: FocusLike): boolean {
  if (
    element.tagName === "TEXTAREA" ||
    element.tagName === "SELECT" ||
    element.isContentEditable
  ) {
    return true;
  }

  return element.tagName === "INPUT" && element.type !== "range";
}
