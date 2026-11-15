/**
 * 申论题型常量（M38.1 根因修复）
 *
 * 纯常量，无 node:crypto / node:fs，客户端可以安全 import。
 * `shenlun-build.ts` 从这里 re-export，公开 API 保持不变。
 */
export const SHENLUN_QUESTION_TYPES = [
  "归纳概括",
  "综合分析",
  "提出对策",
  "公文写作",
  "综合写作",
] as const;

export type ShenlunQuestionType = (typeof SHENLUN_QUESTION_TYPES)[number];
