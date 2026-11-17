/**
 * hintTerms 高亮切分（纯函数，便于 node --test）
 *
 * 同一题块内，把文本按 activeTerms 切成命中/未命中片段。
 * 中文与数字都走 String.indexOf；大小写敏感（站方术语大小写固定）。
 */

export interface TextSegment {
  text: string;
  hit: boolean;
}

/**
 * marker 激活判定。
 *
 * 调用方常传 marker={}，token 也可能没有 markerId；两者都是 undefined 时
 * 不能判定为激活，否则整段题干/选项都会被加上激活底色。
 */
export function isMarkerActive(
  activeMarkerId: string | null | undefined,
  markerId: string | null | undefined,
): boolean {
  return Boolean(markerId) && activeMarkerId === markerId;
}

export function splitHighlight(text: string, terms: readonly string[]): TextSegment[] {
  if (text.length === 0) return [];
  const active = terms.filter((term) => term.length > 0);
  if (active.length === 0) return [{ text, hit: false }];

  const ranges: Array<[number, number]> = [];
  for (const term of active) {
    let from = 0;
    while (from <= text.length - term.length) {
      const index = text.indexOf(term, from);
      if (index === -1) break;
      ranges.push([index, index + term.length]);
      from = index + term.length;
    }
  }

  if (ranges.length === 0) return [{ text, hit: false }];

  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged: Array<[number, number]> = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) {
      last[1] = Math.max(last[1], range[1]);
    } else {
      merged.push([range[0], range[1]]);
    }
  }

  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start), hit: false });
    }
    segments.push({ text: text.slice(start, end), hit: true });
    cursor = end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), hit: false });
  }

  return segments;
}
