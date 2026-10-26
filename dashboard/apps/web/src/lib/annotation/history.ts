import type { TutorialStroke } from "./ink.ts";

/**
 * 批注撤销/重做栈（T9.11a）
 *
 * 快照式：每次操作存整个 strokes 数组的引用（笔画对象本身不变），
 * 最多 50 步。纯函数，不依赖 React。
 */

export const INK_HISTORY_LIMIT = 50;

export interface InkHistory {
  past: TutorialStroke[][];
  present: TutorialStroke[];
  future: TutorialStroke[][];
}

export function createHistory(initial: TutorialStroke[]): InkHistory {
  return { past: [], present: initial, future: [] };
}

export function push(
  history: InkHistory,
  next: TutorialStroke[],
): InkHistory {
  if (history.present === next) return history;
  const past = [...history.past, history.present];
  return {
    past:
      past.length > INK_HISTORY_LIMIT
        ? past.slice(past.length - INK_HISTORY_LIMIT)
        : past,
    present: next,
    future: [],
  };
}

export function undo(history: InkHistory): InkHistory {
  const previous = history.past[history.past.length - 1];
  if (!previous) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redo(history: InkHistory): InkHistory {
  const next = history.future[0];
  if (!next) return history;
  const past = [...history.past, history.present];
  return {
    past:
      past.length > INK_HISTORY_LIMIT
        ? past.slice(past.length - INK_HISTORY_LIMIT)
        : past,
    present: next,
    future: history.future.slice(1),
  };
}

export function canUndo(history: InkHistory): boolean {
  return history.past.length > 0;
}

export function canRedo(history: InkHistory): boolean {
  return history.future.length > 0;
}
