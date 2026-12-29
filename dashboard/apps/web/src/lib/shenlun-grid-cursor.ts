import type { Row } from "@kg/tutorial/shenlun-layout";

export interface TextRangeSelection {
  start: number;
  end: number;
  preview: string;
}

const SENTENCE_TERMINATOR_RE = /[。！？；\n]/u;

function clampOffset(offset: number, length: number): number {
  if (!Number.isFinite(offset)) return 0;
  return Math.max(0, Math.min(length, Math.round(offset)));
}

/**
 * 给定文本字符偏移量，向左右扩展至所属自然句区间（按 。！？；\\n 边界）。
 */
export function findSentenceBoundsAtOffset(
  text: string,
  offset: number,
): { start: number; end: number } {
  const len = text.length;
  if (len === 0) return { start: 0, end: 0 };
  const clamped = clampOffset(offset, len);
  const anchor = clamped >= len ? Math.max(0, len - 1) : clamped;

  let start = anchor;
  while (start > 0 && !SENTENCE_TERMINATOR_RE.test(text[start - 1]!)) {
    start -= 1;
  }
  while (start < len && /\s/u.test(text[start]!)) {
    start += 1;
  }

  let end = anchor;
  while (end < len && !SENTENCE_TERMINATOR_RE.test(text[end]!)) {
    end += 1;
  }
  if (end < len && SENTENCE_TERMINATOR_RE.test(text[end]!) && text[end] !== "\n") {
    end += 1;
  }
  if (end < start) {
    return { start, end: start };
  }
  return { start, end };
}

/**
 * 将 25 格答题纸中点击的格子映射回编辑框字符选区。
 * - expandToSentence=true（超红线格 / 「定位超红线句」）时扩展到所属整句；
 * - 否则精准选中该格对应 token/字符区间。
 */
export function resolveGridCellSelection(
  answerText: string,
  cell: { sourceStart: number; sourceEnd: number; empty: boolean },
  expandToSentence: boolean,
): TextRangeSelection {
  const len = answerText.length;
  if (len === 0) return { start: 0, end: 0, preview: "" };

  const rawStart = clampOffset(cell.sourceStart, len);
  const rawEnd = clampOffset(cell.sourceEnd, len);

  if (expandToSentence) {
    const bounds = findSentenceBoundsAtOffset(answerText, rawStart);
    const preview = answerText.slice(bounds.start, bounds.end).trim().slice(0, 32);
    return { ...bounds, preview };
  }

  if (cell.empty || rawEnd <= rawStart) {
    const caret = Math.min(rawStart, len);
    return { start: caret, end: caret, preview: "" };
  }

  return {
    start: rawStart,
    end: rawEnd,
    preview: answerText.slice(rawStart, rawEnd).slice(0, 24),
  };
}

/**
 * 寻找 25 格排版结果中首个超过红线（limit）的非空格所在整句。
 */
export function findFirstOverflowRange(
  answerText: string,
  rows: readonly Row[],
  limit: number,
  columns: number,
): (TextRangeSelection & { row: number; col: number; cellPos: number }) | null {
  if (!limit || limit <= 0 || answerText.length === 0) return null;
  for (const row of rows) {
    for (const cell of row.cells) {
      if (cell.empty) continue;
      const absPos = row.index * columns + cell.column + 1;
      if (absPos > limit || cell.overflow) {
        const sel = resolveGridCellSelection(answerText, cell, true);
        return {
          ...sel,
          row: row.index,
          col: cell.column,
          cellPos: absPos,
        };
      }
    }
  }
  return null;
}
