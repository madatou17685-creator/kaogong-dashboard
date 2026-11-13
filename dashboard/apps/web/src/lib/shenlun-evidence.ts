/**
 * 申论自评证据链（SLE-1）
 *
 * 纯字符串函数，不读 DOM / localStorage、不调模型：
 *  - 采分点已绑材料原文（内容侧）；这里补的是「我的答案里哪句话覆盖了它」；
 *  - 逐字校验只容忍空白与 NFKC 全半角差异，不改写、不做同义词匹配；
 *  - 未绑定 / 校验失败都不参与覆盖口径，只用于界面上的「未验证」提示。
 */

/** 少于 4 个逻辑字符的碎片不进入选句列表（如「一是」），但仍可被手动绑定 */
export const SHENLUN_QUOTE_MIN_LOGICAL_LENGTH = 4;

/** 句子终止符；换行也算一句结束，避免整段挤成一个按钮 */
const SENTENCE_PATTERN = /[^。！？；!?;\n]+[。！？；!?;\n]*/gu;

export type ShenlunEvidenceState = "bound" | "invalid" | "none";

export interface ShenlunPointEvidence {
  state: ShenlunEvidenceState;
  quote: string | null;
}

/**
 * 逐字校验的归一化：NFKC 处理全半角（含全角逗号），去全部空白。
 * 刻意不删标点——删掉标点会让「词沙拉」也能通过校验；
 * 但 NFKC 仍会把宽度不同的同类标点折成同一个，属于合法等价。
 */
export function normalizeShenlunQuoteText(value: string): string {
  return (value ?? "").normalize("NFKC").replace(/\s+/gu, "");
}

export function countShenlunQuoteLogicalChars(value: string): number {
  return normalizeShenlunQuoteText(value).length;
}

/**
 * 把本稿答案切成可点击的句子，按原文顺序返回。
 * 保留终止符（原句必须能在答案里逐字找到）；过滤空句与过短碎片；同一句只留一次。
 */
export function splitShenlunAnswerSentences(answerText: string): string[] {
  const seen = new Set<string>();
  const sentences: string[] = [];
  for (const match of (answerText ?? "").matchAll(SENTENCE_PATTERN)) {
    const sentence = match[0].trim();
    if (sentence.length === 0) continue;
    if (countShenlunQuoteLogicalChars(sentence) < SHENLUN_QUOTE_MIN_LOGICAL_LENGTH) {
      continue;
    }
    if (seen.has(sentence)) continue;
    seen.add(sentence);
    sentences.push(sentence);
  }
  return sentences;
}

/** 原句是否逐字出现在本稿答案里（空白与全半角差异不算改写） */
export function isShenlunQuoteInAnswer(
  quote: string,
  answerText: string,
): boolean {
  const normalizedQuote = normalizeShenlunQuoteText(quote);
  if (normalizedQuote.length === 0) return false;
  return normalizeShenlunQuoteText(answerText).includes(normalizedQuote);
}

/**
 * 解析某条自评的证据状态。
 * - 没绑过（含旧记录）→ none
 * - 绑了但本稿找不到 → invalid（界面要提示重绑，不静默丢弃）
 * - 找到 → bound
 */
export function resolveShenlunPointEvidence(
  review: { userQuote?: string } | null | undefined,
  answerText: string,
): ShenlunPointEvidence {
  const raw = review?.userQuote;
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return { state: "none", quote: null };
  }
  return isShenlunQuoteInAnswer(raw, answerText)
    ? { state: "bound", quote: raw }
    : { state: "invalid", quote: raw };
}

/** 只有 covered / partial 需要原句；missed 不参与「未验证」统计 */
export function shenlunEvidenceNeedsQuote(status: string | null): boolean {
  return status === "covered" || status === "partial";
}
