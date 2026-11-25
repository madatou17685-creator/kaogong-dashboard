/**
 * 精读增强块的纯函数（M41）
 *
 * - `source-compare`：来源对照，短摘录 + 本站精讲
 * - `step-drill`：分步推演，逐步小问 + 即时反馈
 *
 * 本文件不读文件、不依赖 React；构建校验、检查脚本与客户端组件共用。
 */
import type {
  RawCalcInputBlock,
  RawRichParagraph,
  RawRichParagraphs,
  RawSourceCompareBlock,
  RawStepDrillBlock,
} from "./raw-types.ts";

export type {
  RawCalcInputBlock,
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

const NON_TEXT_KEYS = new Set([
  "id",
  "type",
  "style",
  "tone",
  "noteTone",
  "variant",
  "hintTerms",
  "markerId",
  "markerTone",
  "hideHintUnderline",
  "disableHintLink",
  "annotation",
  "media",
  "key",
  "answer",
  "sourceTier",
  "sourceLabel",
  "sourceKind",
  "sourceBlockId",
  "src",
  "maxWidth",
  "ratio",
  "mediaType",
  "aspect",
  "layout",
  "stemMediaLayout",
  "kind",
  "sourceQuestionId",
  "visualKind",
  "status",
  "verdict",
  "answerKey",
  "isAnswer",
  "checks",
]);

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

  // 若是富文本 token（带 text 字符串字段或纯 fraction 节点），仅提取 text 与白名单结构字段，
  // 绝不把 style（如 color-blue / strong / underline-wavy）、hintTerms、markerTone 等拼进文本。
  if (typeof value.text === "string" || isRecord(value.fraction)) {
    if (typeof value.text === "string") out.push(value.text);
    if (isRecord(value.fraction)) {
      collectRichText(value.fraction.numerator, out);
      out.push("/");
      collectRichText(value.fraction.denominator, out);
    }
    if (Array.isArray(value.tokens)) collectRichText(value.tokens, out);
    if (Array.isArray(value.children)) collectRichText(value.children, out);
    if (Array.isArray(value.spans)) collectRichText(value.spans, out);
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    if (NON_TEXT_KEYS.has(key)) continue;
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
    const hasPage = quote.page !== undefined;
    const hasLocator =
      typeof quote.locator === "string" && quote.locator.trim().length > 0;
    if (!hasPage && !hasLocator) {
      problems.push(`quotes[${index}] 必须写 page 或 locator`);
    }
    if (hasPage) {
      if (
        typeof quote.page !== "number" ||
        !Number.isInteger(quote.page) ||
        quote.page <= 0
      ) {
        problems.push(`quotes[${index}].page 非正整数`);
      } else if (options.pageNumbers && !options.pageNumbers.has(quote.page)) {
        problems.push(
          `quotes[${index}].page=${quote.page} 不在 source-pages.json`,
        );
      }
    }
    if (quote.locator !== undefined && !hasLocator) {
      problems.push(`quotes[${index}].locator 为空`);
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
  for (const key of ["leftTitle", "rightTitle"] as const) {
    const value = block[key];
    if (value !== undefined && (typeof value !== "string" || value.trim().length === 0)) {
      problems.push(`${key} 为空`);
    }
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

/** 校验 `calc-input`；返回问题列表，空数组表示通过 */
export function validateCalcInputBlock(block: RawCalcInputBlock): string[] {
  const problems: string[] = [];
  if (richTextToPlain(block.prompt).length === 0) {
    problems.push("prompt 为空");
  }
  if (
    typeof block.answerValue !== "number" ||
    !Number.isFinite(block.answerValue)
  ) {
    problems.push("answerValue 必须是有限数值");
  }
  if (
    typeof block.tolerance !== "number" ||
    !Number.isFinite(block.tolerance) ||
    block.tolerance <= 0
  ) {
    problems.push("tolerance 必须是大于 0 的有限数值");
  }
  if (block.unit !== undefined && block.unit.trim().length === 0) {
    problems.push("unit 为空");
  }
  if (block.hint !== undefined && richTextToPlain(block.hint).length === 0) {
    problems.push("hint 存在但为空");
  }
  if (plainParagraphs(block.explanation).length === 0) {
    problems.push("explanation 为空");
  }
  if (block.source !== undefined && block.source.trim().length === 0) {
    problems.push("source 为空");
  }
  return problems;
}

/**
 * 解析用户输入：只接受数字、小数、负号和千分位逗号。
 * 单位由 `unit` 单独展示，输入里出现「亿元/万」等文字视为无效，避免歧义。
 */
export function parseCalcInput(raw: string): number | null {
  const normalized = raw
    .replace(/[,\s，]/gu, "")
    .replace(/^\+/u, "");
  if (!/^-?\d+(?:\.\d+)?$/u.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/** 按绝对容差判分；解析失败返回 correct=false、value=null */
export function scoreCalcInput(
  block: Pick<RawCalcInputBlock, "answerValue" | "tolerance">,
  raw: string,
): { correct: boolean; value: number | null } {
  const value = parseCalcInput(raw);
  if (value === null) return { correct: false, value: null };
  return {
    correct: Math.abs(value - block.answerValue) <= block.tolerance,
    value,
  };
}

export interface CalcInputAnalysis {
  value: number | null;
  correct: boolean;
  /** value - answerValue */
  diff: number | null;
  /** |diff| / |answerValue|；answerValue=0 时为 null */
  relativeError: number | null;
  direction: "over" | "under" | "exact" | null;
  /** 若答案与正确答案接近 10/100/1000 倍，返回该倍数；否则 null */
  magnitudeFactor: number | null;
  /** 单位是 %，但用户填了 ≤1 的小数 */
  percentLooksDecimal: boolean;
  allowedMin: number;
  allowedMax: number;
}

/**
 * 估算填空反馈：容差、方向、相对误差、量级、百分数填写提示。
 * 纯函数，不依赖 React；UI 只负责把结构化结果转成文案。
 */
export function analyzeCalcInput(
  block: Pick<RawCalcInputBlock, "answerValue" | "tolerance" | "unit">,
  raw: string,
): CalcInputAnalysis {
  const allowedMin = block.answerValue - block.tolerance;
  const allowedMax = block.answerValue + block.tolerance;
  const value = parseCalcInput(raw);
  if (value === null) {
    return {
      value: null,
      correct: false,
      diff: null,
      relativeError: null,
      direction: null,
      magnitudeFactor: null,
      percentLooksDecimal: false,
      allowedMin,
      allowedMax,
    };
  }

  const diff = value - block.answerValue;
  const absDiff = Math.abs(diff);
  const correct = absDiff <= block.tolerance;
  const relativeError =
    block.answerValue === 0 ? null : absDiff / Math.abs(block.answerValue);
  const direction = diff > 0 ? "over" : diff < 0 ? "under" : "exact";

  let magnitudeFactor: number | null = null;
  if (!correct && value !== 0 && block.answerValue !== 0) {
    const ratio = value / block.answerValue;
    const exponent = Math.round(Math.log10(Math.abs(ratio)));
    const factor = 10 ** exponent;
    if (exponent !== 0 && Math.abs(ratio / factor - 1) <= 0.1) {
      magnitudeFactor = factor;
    }
  }

  const percentLooksDecimal =
    typeof block.unit === "string" &&
    block.unit.includes("%") &&
    Math.abs(value) <= 1 &&
    Math.abs(block.answerValue) >= 5;

  return {
    value,
    correct,
    diff,
    relativeError,
    direction,
    magnitudeFactor,
    percentLooksDecimal,
    allowedMin,
    allowedMax,
  };
}
