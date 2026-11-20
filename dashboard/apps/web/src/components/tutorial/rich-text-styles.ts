import type { RawRichToken } from "@kg/tutorial";

/** 富文本样式表（服务端与客户端共用，避免两套映射漂移） */

export const STYLE_CLASSES: Record<string, string> = {
  strong: "font-semibold text-ink",
  highlight: "rounded bg-accent/15 px-0.5 text-ink",
  "highlight-blue": "rounded bg-accent/15 px-0.5 text-ink",
  "highlight-cyan": "rounded bg-accent/15 px-0.5 text-ink",
  "highlight-yellow": "rounded bg-warning/15 px-0.5 text-ink",
  "highlight-orange": "rounded bg-warning/15 px-0.5 text-ink",
  "highlight-green": "rounded bg-positive/15 px-0.5 text-ink",
  "highlight-rose": "rounded bg-negative/15 px-0.5 text-ink",
  "color-blue": "text-accent",
  "color-purple": "text-accent",
  "color-green": "text-positive",
  "color-rose": "text-negative",
  "color-orange": "text-warning",
  "text-orange": "text-warning",
  "text-rose": "text-negative",
  underline: "underline decoration-line-strong underline-offset-2",
  "underline-rose": "underline decoration-negative/60 underline-offset-2",
  "underline-wavy":
    "underline decoration-accent decoration-wavy underline-offset-4",
  "number-badge":
    "inline-flex items-baseline rounded border border-line bg-surface-2 px-1 tabular-nums text-ink",
};

const CONCEPT_BASE =
  "inline-flex items-baseline rounded-[4px] border border-line border-l bg-surface-2 px-1 text-ink";

const CONCEPT_TONES: Record<string, string> = {
  "concept-blue": "border-l-accent",
  "concept-cyan": "border-l-accent",
  "concept-teal": "border-l-accent",
  "concept-purple": "border-l-accent",
  "concept-indigo": "border-l-accent",
  "concept-fuchsia": "border-l-accent",
  "concept-slate": "border-l-line-strong",
  "concept-green": "border-l-positive",
  "concept-lime": "border-l-positive",
  "concept-amber": "border-l-warning",
  "concept-orange": "border-l-warning",
  "concept-rose": "border-l-negative",
  "concept-red": "border-l-negative",
};

export function hasHintUnderline(token: RawRichToken): boolean {
  return Boolean(token.hintTerms?.length) && token.hideHintUnderline !== true;
}

/**
 * 容错：站方部分字段把「段落数组」或字符串塞进 token 位置。
 * 统一成 token[]，避免客户端在 `.map` 上崩溃。
 */
export function normalizeTokens(value: unknown): RawRichToken[] {
  if (typeof value === "string") return [{ text: value }];
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item === "string") return [{ text: item }];
    if (Array.isArray(item)) return item as RawRichToken[];
    if (typeof item === "object" && item !== null) return [item as RawRichToken];
    return [];
  });
}

export function hintUnderlineClass(token: RawRichToken): string {
  return hasHintUnderline(token)
    ? "underline decoration-dotted decoration-muted/70 underline-offset-2"
    : "";
}

/** token 的完整 className（不含 hint 交互态） */
export function tokenClass(token: RawRichToken): string {
  const conceptTone = token.style ? CONCEPT_TONES[token.style] : undefined;
  return [
    token.style ? STYLE_CLASSES[token.style] : "",
    conceptTone ? CONCEPT_BASE : "",
    conceptTone ?? "",
    hintUnderlineClass(token),
  ]
    .filter(Boolean)
    .join(" ");
}
