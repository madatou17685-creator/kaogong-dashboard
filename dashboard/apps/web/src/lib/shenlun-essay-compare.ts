/**
 * 申论大作文 · 本地文字比对（M29）
 *
 * 口径：
 *  - 纯确定性文字逻辑，不调用模型、不做法律/内容判断；
 *  - 只输出「命中 / 覆盖率」与建议自评，不出现「正确率 / 评分 / 分数」；
 *  - 参考提纲不唯一，用自己的话复述覆盖率会偏低，页面必须显示 disclaimer。
 *
 * 算法对齐参考项目 local-quiz/review_hints.py：
 *  断句 → 按逗号/顿号切片段 → 引号/书名号/数字作为独立片段
 *  → 片段与作答最长连续匹配 >= 60% 记命中
 *  → 覆盖率 >= 80% 已掌握，>= 35% 部分掌握，否则需复习。
 */

export const SHENLUN_ESSAY_COMPARE_DISCLAIMER =
  "本地文字比对，仅供自评参考；不是评分，也不代表官方标准。";

export const SHENLUN_ESSAY_COMPARE_FULL = 0.8;
export const SHENLUN_ESSAY_COMPARE_PARTIAL = 0.35;
export const SHENLUN_ESSAY_COMPARE_HIT_RATIO = 0.6;

export type ShenlunEssaySuggestion = "correct" | "partial" | "wrong";

export const SHENLUN_ESSAY_SUGGESTION_LABELS: Record<
  ShenlunEssaySuggestion,
  string
> = {
  correct: "已掌握",
  partial: "部分掌握",
  wrong: "需复习",
};

export interface ShenlunEssayCompareSegment {
  text: string;
  hit: boolean;
  ratio: number;
}

export interface ShenlunEssayCompareRole {
  role: string;
  text: string;
  segments: ShenlunEssayCompareSegment[];
  coverage: number;
  hitCount: number;
  total: number;
}

export interface ShenlunEssayCompareKeyword {
  keyword: string;
  hit: boolean;
}

export interface ShenlunEssayCompareResult {
  coverage: number;
  roles: ShenlunEssayCompareRole[];
  keywords: ShenlunEssayCompareKeyword[];
  suggestion: ShenlunEssaySuggestion;
  suggestionLabel: string;
  disclaimer: string;
}

export interface ShenlunEssayCompareModelRow {
  role: string;
  text: string;
}

const SPECIAL_PATTERNS = [
  "《[^》\\n]{1,60}》",
  "「[^」\\n]{1,60}」",
  "“[^”\\n]{1,60}”",
  "\"[^\"\\n]{1,60}\"",
  "'[^'\\n]{1,60}'",
  "\\d+(?:\\.\\d+)?\\s*%",
  "百分之[一二三四五六七八九十百千万\\d\\s]+",
  "\\d+\\s*(?:日|天|个月|月|年|小时|分钟)",
].join("|");

const MIN_SEGMENT_LENGTH = 4;
const MIN_SPECIAL_LENGTH = 2;

/** NFKC + 小写 + 去空白与标点；与参考项目的 comparison_text 对齐。 */
export function normalizeShenlunEssayText(value: string): string {
  return (value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}]/gu, "");
}

function keptLength(value: string): number {
  return value.replace(/\s+/g, "").length;
}

/** 把参考句切成比对片段，按原文顺序返回。 */
export function splitShenlunEssaySegments(reference: string): string[] {
  const segments: string[] = [];
  const sentences = (reference ?? "").split(/[。；！？\n→]+/u);
  for (const sentence of sentences) {
    const clauses = sentence.split(/[，、]+/u);
    for (const clause of clauses) {
      const text = clause.trim();
      if (!text) continue;
      const special = new RegExp(SPECIAL_PATTERNS, "gu");
      let cursor = 0;
      let match: RegExpExecArray | null;
      while ((match = special.exec(text)) !== null) {
        const start = match.index;
        if (start > cursor) {
          const gap = text.slice(cursor, start).trim();
          if (
            keptLength(gap) >= MIN_SEGMENT_LENGTH &&
            normalizeShenlunEssayText(gap)
          ) {
            segments.push(gap);
          }
        }
        const fragment = match[0].trim();
        if (
          fragment.length >= MIN_SPECIAL_LENGTH &&
          normalizeShenlunEssayText(fragment)
        ) {
          segments.push(fragment);
        }
        cursor = start + match[0].length;
      }
      const tail = text.slice(cursor).trim();
      if (
        keptLength(tail) >= MIN_SEGMENT_LENGTH &&
        normalizeShenlunEssayText(tail)
      ) {
        segments.push(tail);
      }
    }
  }
  return segments;
}

/** 最长公共连续子串长度；用于「片段是否被写到」的模糊命中。 */
function longestCommonSubstringLength(left: string, right: string): number {
  if (!left || !right) return 0;
  let best = 0;
  let previous = new Array<number>(right.length + 1).fill(0);
  for (let row = 1; row <= left.length; row += 1) {
    const current = new Array<number>(right.length + 1).fill(0);
    const char = left.charAt(row - 1);
    for (let column = 1; column <= right.length; column += 1) {
      if (char === right.charAt(column - 1)) {
        const value = (previous[column - 1] ?? 0) + 1;
        current[column] = value;
        if (value > best) best = value;
      }
    }
    previous = current;
  }
  return best;
}

function segmentRatio(
  normalizedSegment: string,
  normalizedAnswer: string,
): number {
  if (!normalizedSegment || !normalizedAnswer) return 0;
  if (normalizedAnswer.includes(normalizedSegment)) return 1;
  return (
    longestCommonSubstringLength(normalizedSegment, normalizedAnswer) /
    normalizedSegment.length
  );
}

export function suggestionForShenlunEssayCoverage(
  coverage: number,
  empty = false,
): ShenlunEssaySuggestion {
  const value = Number.isFinite(coverage) ? coverage : 0;
  if (empty || value < SHENLUN_ESSAY_COMPARE_PARTIAL) return "wrong";
  if (value >= SHENLUN_ESSAY_COMPARE_FULL) return "correct";
  return "partial";
}

/** 比对一篇作答与 6 段骨架；标题等关键词单独查。 */
export function compareShenlunEssayAnswer(input: {
  answer: string;
  model: readonly ShenlunEssayCompareModelRow[];
  keywords?: readonly string[];
}): ShenlunEssayCompareResult {
  const answer = input.answer ?? "";
  const normalizedAnswer = normalizeShenlunEssayText(answer);
  const empty = normalizedAnswer.length === 0;
  let overallHit = 0;
  let overallTotal = 0;
  const roles: ShenlunEssayCompareRole[] = [];

  for (const row of input.model) {
    const segments: ShenlunEssayCompareSegment[] = [];
    let hitChars = 0;
    let totalChars = 0;
    for (const text of splitShenlunEssaySegments(row.text)) {
      const normalizedSegment = normalizeShenlunEssayText(text);
      if (!normalizedSegment) continue;
      const ratio = empty
        ? 0
        : segmentRatio(normalizedSegment, normalizedAnswer);
      const hit = !empty && ratio >= SHENLUN_ESSAY_COMPARE_HIT_RATIO;
      segments.push({ text, hit, ratio });
      totalChars += text.length;
      if (hit) hitChars += text.length;
    }
    const coverage = totalChars > 0 ? hitChars / totalChars : 0;
    roles.push({
      role: row.role,
      text: row.text,
      segments,
      coverage,
      hitCount: segments.filter((segment) => segment.hit).length,
      total: segments.length,
    });
    overallHit += hitChars;
    overallTotal += totalChars;
  }

  const coverage = overallTotal > 0 ? overallHit / overallTotal : 0;
  const suggestion = suggestionForShenlunEssayCoverage(coverage, empty);
  const keywords = (input.keywords ?? []).flatMap((keyword) =>
    keyword
      .split("/")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => ({
        keyword: part,
        hit: !empty && normalizedAnswer.includes(normalizeShenlunEssayText(part)),
      })),
  );

  return {
    coverage,
    roles,
    keywords,
    suggestion,
    suggestionLabel: SHENLUN_ESSAY_SUGGESTION_LABELS[suggestion],
    disclaimer: SHENLUN_ESSAY_COMPARE_DISCLAIMER,
  };
}
