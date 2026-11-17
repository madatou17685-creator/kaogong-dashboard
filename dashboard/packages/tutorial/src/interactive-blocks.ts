/**
 * 精读增强块的纯函数（M41）
 *
 * - `source-compare`：来源对照，短摘录 + 本站精讲
 * - `step-drill`：分步推演，逐步小问 + 即时反馈
 *
 * 本文件不读文件、不依赖 React；构建校验、检查脚本与客户端组件共用。
 */
import type {
  RawRichParagraph,
  RawRichParagraphs,
  RawSourceCompareBlock,
  RawStepDrillBlock,
} from "./raw-types.ts";

export type {
  RawRichParagraph,
  RawRichParagraphs,
  RawSourceCompareBlock,
  RawSourceKind,
  RawSourceQuote,
  RawStepDrillBlock,
  RawStepDrillOption,
  RawStepDrillStep,
} from "./raw-types.ts";

/** 单条原稿摘录的校验上限；内容规范建议 ≤60 字 */
export const SOURCE_QUOTE_MAX_CHARS = 80;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function collectRichText(value: unknown, out: string[]): void {
  if (typeof value === "string") {
    out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectRichText(item, out);
    return;
  }
  if (!isRecord(value)) return;
  if (typeof value.text === "string") out.push(value.text);
  for (const [key, child] of Object.entries(value)) {
    if (key === "text") continue;
    collectRichText(child, out);
  }
}

/** 富文本 → 纯文本；只用于长度和非空校验，不改变原内容 */
export function richTextToPlain(value: unknown): string {
  const parts: string[] = [];
  collectRichText(value, parts);
  return parts.join("").replace(/\s+/gu, " ").trim();
}

function plainParagraphs(value: unknown): string {
  if (!Array.isArray(value)) return richTextToPlain(value);
  return value
    .map((paragraph) => richTextToPlain(paragraph))
    .filter((text) => text.length > 0)
    .join("\n");
}

function optionKeys(step: { options?: unknown }): string[] {
  if (!Array.isArray(step.options)) return [];
  return step.options
    .map((option) =>
      isRecord(option) && typeof option.key === "string" ? option.key : "",
    )
    .filter((key) => key.length > 0);
}

export interface SourceCompareValidationOptions {
  /** 合法 PDF 顺序页集合；传入时校验 quote.page */
  pageNumbers?: ReadonlySet<number>;
}

/** 校验 `source-compare`；返回问题列表，空数组表示通过 */
export function validateSourceCompareBlock(
  block: RawSourceCompareBlock,
  options: SourceCompareValidationOptions = {},
): string[] {
  const problems: string[] = [];
  if (!Array.isArray(block.quotes) || block.quotes.length === 0) {
    problems.push("quotes 为空");
  } else if (block.quotes.length > 4) {
    problems.push("quotes 超过 4 条");
  }

  for (const [index, quote] of (block.quotes ?? []).entries()) {
    if (!isRecord(quote)) {
      problems.push(`quotes[${index}] 不是对象`);
      continue;
    }
    if (
      typeof quote.sourceName !== "string" ||
      quote.sourceName.trim().length === 0
    ) {
      problems.push(`quotes[${index}].sourceName 为空`);
    }
    if (quote.sourceKind !== "primary" && quote.sourceKind !== "secondary") {
      problems.push(`quotes[${index}].sourceKind 非法`);
    }
    if (
      typeof quote.page !== "number" ||
      !Number.isInteger(quote.page) ||
      quote.page <= 0
    ) {
      problems.push(`quotes[${index}].page 非正整数`);
    } else if (options.pageNumbers && !options.pageNumbers.has(quote.page)) {
      problems.push(`quotes[${index}].page=${quote.page} 不在 source-pages.json`);
    }
    const text = richTextToPlain(quote.text);
    if (text.length === 0) {
      problems.push(`quotes[${index}].text 为空`);
    } else if (text.length > SOURCE_QUOTE_MAX_CHARS) {
      problems.push(
        `quotes[${index}].text ${text.length} 字，超过 ${SOURCE_QUOTE_MAX_CHARS} 字上限`,
      );
    }
  }

  if (plainParagraphs(block.ourReading).length === 0) {
    problems.push("ourReading 为空");
  }
  if (
    block.difference !== undefined &&
    plainParagraphs(block.difference).length === 0
  ) {
    problems.push("difference 存在但为空");
  }
  if (
    block.sourceBlockId !== undefined &&
    (typeof block.sourceBlockId !== "string" ||
      block.sourceBlockId.trim().length === 0)
  ) {
    problems.push("sourceBlockId 必须是非空字符串");
  }

  return problems;
}

/** 校验 `step-drill`；返回问题列表，空数组表示通过 */
export function validateStepDrillBlock(block: RawStepDrillBlock): string[] {
  const problems: string[] = [];
  if (!Array.isArray(block.steps) || block.steps.length < 2) {
    problems.push("steps 少于 2 步");
    return problems;
  }
  if (block.steps.length > 12) {
    problems.push("steps 超过 12 步");
  }

  const stepIds = new Set<string>();
  for (const [index, step] of block.steps.entries()) {
    if (!isRecord(step)) {
      problems.push(`steps[${index}] 不是对象`);
      continue;
    }
    if (typeof step.id !== "string" || step.id.trim().length === 0) {
      problems.push(`steps[${index}].id 为空`);
    } else if (stepIds.has(step.id)) {
      problems.push(`steps[${index}].id 重复：${step.id}`);
    } else {
      stepIds.add(step.id);
    }

    if (richTextToPlain(step.prompt).length === 0) {
      problems.push(`steps[${index}].prompt 为空`);
    }

    const options = Array.isArray(step.options) ? step.options : [];
    if (options.length < 2 || options.length > 5) {
      problems.push(`steps[${index}].options 必须 2–5 个`);
    }
    const keys = optionKeys(step);
    if (keys.length !== options.length) {
      problems.push(`steps[${index}] 存在缺少 key 的选项`);
    }
    if (new Set(keys).size !== keys.length) {
      problems.push(`steps[${index}] 选项 key 重复`);
    }
    if (typeof step.answer !== "string" || !keys.includes(step.answer)) {
      problems.push(`steps[${index}].answer 不在 options[].key`);
    }
    for (const [optionIndex, option] of options.entries()) {
      if (!isRecord(option)) {
        problems.push(`steps[${index}].options[${optionIndex}] 不是对象`);
        continue;
      }
      if (richTextToPlain(option.text).length === 0) {
        problems.push(`steps[${index}].options[${optionIndex}].text 为空`);
      }
    }
    if (plainParagraphs(step.explanation).length === 0) {
      problems.push(`steps[${index}].explanation 为空`);
    }
  }

  if (
    block.summary !== undefined &&
    plainParagraphs(block.summary).length === 0
  ) {
    problems.push("summary 存在但为空");
  }
  return problems;
}

export type StepDrillAssignment = [stepId: string, optionKey: string];

/** 分步答案编码成 localStorage 的 choice 字符串 */
export function encodeStepDrillAnswers(
  assignments: readonly StepDrillAssignment[],
): string {
  return JSON.stringify(assignments.map(([stepId, key]) => [stepId, key]));
}

/** 解析 choice；坏 JSON / 坏结构返回空数组，不抛错 */
export function decodeStepDrillAnswers(
  choice: string | null | undefined,
): StepDrillAssignment[] {
  if (!choice) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(choice);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const assignments: StepDrillAssignment[] = [];
  for (const item of parsed) {
    if (
      Array.isArray(item) &&
      item.length === 2 &&
      typeof item[0] === "string" &&
      typeof item[1] === "string"
    ) {
      assignments.push([item[0], item[1]]);
    }
  }
  return assignments;
}

/** 全部步骤都答对才算正确；缺步、多步、错一步都 false */
export function scoreStepDrill(
  expected: Readonly<Record<string, string>>,
  assignments: readonly StepDrillAssignment[],
): boolean {
  const expectedIds = Object.keys(expected);
  if (expectedIds.length === 0) return false;
  if (assignments.length !== expectedIds.length) return false;
  const actual = new Map(assignments);
  return expectedIds.every((stepId) => actual.get(stepId) === expected[stepId]);
}

/** 从步骤定义生成 expected 映射，供组件与测试共用 */
export function expectedStepAnswers(
  block: RawStepDrillBlock,
): Record<string, string> {
  return Object.fromEntries(
    block.steps.map((step) => [step.id, step.answer] as const),
  );
}

/** 把富文本段落转成单段 token 数组，便于渲染 string | RichParagraph */
export function toRichParagraph(
  value: string | RawRichParagraph,
): RawRichParagraph {
  return typeof value === "string" ? [{ text: value }] : value;
}

/** 把富文本段落数组原样返回；string 视为单段 */
export function toRichParagraphs(
  value: string | RawRichParagraphs | undefined,
): RawRichParagraphs {
  if (value === undefined) return [];
  if (typeof value === "string") return [[{ text: value }]];
  return value;
}
